import JSZip from 'jszip';
import { KmzData, KmzFolder, KmzPoint } from '@/utils/interfaces';

// Reads the points of a KMZ or KML too big for DOMParser: the oil field export
// unzips to 231 MB. The text is streamed and cut at each </Placemark>, so only a
// small piece is in memory at a time. Lines and polygons are skipped.

const PLACEMARK_END = '</Placemark>';

// Reject a file without a <kml> tag in its first characters, before buffering it all
const MAX_HEADER_LENGTH = 65536;

// How empty cells are written in the description table
const EMPTY_VALUE = '<Null>';

const ENTITIES: Record<string, string> = {
  lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  deg: '°', ordm: 'º', ordf: 'ª',
};

// JSZip documents internalStream, but its type definitions leave it out
type StreamableEntry = JSZip.JSZipObject & {
  internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
};

/** A problem with the file itself. The message is written for the user. */
export class KmzReadError extends Error { }

function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;

  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (match, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? match;
    const code = hex ? parseInt(hex, 16) : parseInt(dec, 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

// Content of the first <tag>, with the CDATA wrapper or the XML escaping removed
function readTag(xml: string, tag: string): string {
  const start = xml.indexOf(`<${tag}>`);
  if (start === -1) return '';

  const from = start + tag.length + 2;
  const text = xml.slice(from, xml.indexOf(`</${tag}>`, from)).trim();
  return text.startsWith('<![CDATA[') ? text.slice(9, -3) : decodeEntities(text);
}

class PointCollector {
  private readonly decoder = new TextDecoder();
  private readonly points: KmzPoint[] = [];
  private readonly folders = new Map<string, KmzFolder>();
  private readonly strings = new Map<string, string>();
  private readonly openFolders: string[] = [];
  private buffer = '';
  private searchFrom = 0;
  private hasHeader = false;
  private placemarkCount = 0;
  private invalidPointCount = 0;

  push(chunk: Uint8Array) {
    this.addText(this.decoder.decode(chunk, { stream: true }));
  }

  finish(fileName: string): KmzData {
    this.addText(this.decoder.decode());

    if (!this.hasHeader) throw new KmzReadError('This is not a KML file.');
    if (!this.buffer.includes('</kml>')) {
      throw new KmzReadError('The file is incomplete: its end is missing.');
    }
    if (this.points.length === 0) throw new KmzReadError('The file has no points.');

    return {
      fileName,
      points: this.points,
      folders: [...this.folders.values()],
      placemarkCount: this.placemarkCount,
      invalidPointCount: this.invalidPointCount,
    };
  }

  private addText(text: string) {
    this.buffer += text;

    if (!this.hasHeader) {
      this.hasHeader = /<kml[\s>]/.test(this.buffer);
      if (!this.hasHeader) {
        if (this.buffer.length > MAX_HEADER_LENGTH) throw new KmzReadError('This is not a KML file.');
        return;
      }
    }

    let blockStart = 0;
    let end = this.buffer.indexOf(PLACEMARK_END, this.searchFrom);
    while (end !== -1) {
      this.readBlock(this.buffer.slice(blockStart, end));
      blockStart = end + PLACEMARK_END.length;
      end = this.buffer.indexOf(PLACEMARK_END, blockStart);
    }

    this.buffer = this.buffer.slice(blockStart);
    // The closing tag may be split between two chunks
    this.searchFrom = Math.max(0, this.buffer.length - PLACEMARK_END.length);
  }

  // A block is one placemark plus whatever came before it, like a new folder
  private readBlock(block: string) {
    const start = block.indexOf('<Placemark');
    if (start === -1) return;

    this.trackFolders(block.slice(0, start));
    this.placemarkCount++;

    const pointStart = block.indexOf('<Point', start);
    if (pointStart === -1) return;

    const [longitude, latitude, altitude] = readTag(block.slice(pointStart), 'coordinates').split(',').map(parseFloat);
    if (!(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) {
      this.invalidPointCount++;
      return;
    }

    const placemark = block.slice(start, pointStart);
    this.addPoint({
      folder: this.keep(this.openFolders.join(' / ')),
      name: this.keep(readTag(placemark, 'name').trim()),
      latitude,
      longitude,
      altitude: Number.isFinite(altitude) ? altitude : null,
      fields: this.readFields(readTag(placemark, 'description')),
    });
  }

  private trackFolders(xml: string) {
    for (const [tag, name] of xml.matchAll(/<\/Folder>|<Folder[^>]*>(?:\s*<name>([^<]*)<\/name>)?/g)) {
      if (tag === '</Folder>') this.openFolders.pop();
      else this.openFolders.push(decodeEntities(name ?? '').trim() || '(no name)');
    }
  }

  // The description is an HTML table with one field and its value per row
  private readFields(html: string): Record<string, string> {
    const fields: Record<string, string> = {};
    const rows = html.matchAll(/<tr[^>]*>\s*<td[^>]*>([^<]*)<\/td>\s*<td[^>]*>([^<]*)<\/td>\s*<\/tr>/g);

    for (const [, rawField, rawValue] of rows) {
      const value = decodeEntities(rawValue).trim();
      fields[this.keep(decodeEntities(rawField).trim())] = value === EMPTY_VALUE ? '' : this.keep(value);
    }
    return fields;
  }

  private addPoint(point: KmzPoint) {
    this.points.push(point);

    let folder = this.folders.get(point.folder);
    if (!folder) {
      folder = { name: point.folder, pointCount: 0, fields: new Map() };
      this.folders.set(point.folder, folder);
    }
    folder.pointCount++;

    for (const field in point.fields) {
      let values = folder.fields.get(field);
      if (!values) {
        values = new Map();
        folder.fields.set(field, values);
      }
      const value = point.fields[field];
      values.set(value, (values.get(value) ?? 0) + 1);
    }
  }

  // Chrome implements a slice as a reference to the text it was cut from, so
  // keeping one keeps the whole chunk alive. Store one real copy of each text.
  private keep(text: string): string {
    let kept = this.strings.get(text);
    if (kept === undefined) {
      kept = JSON.parse(JSON.stringify(text)) as string;
      this.strings.set(kept, kept);
    }
    return kept;
  }
}

async function openZip(file: File): Promise<StreamableEntry> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new KmzReadError('The KMZ is damaged or incomplete.');
  }

  const entry = zip.file('doc.kml') ?? zip.file(/\.kml$/i)[0];
  if (!entry) throw new KmzReadError('There is no KML inside this file.');
  return entry as StreamableEntry;
}

// JSZip goes back to the event loop between chunks, which keeps the page responsive
function readZipEntry(entry: StreamableEntry, onChunk: (chunk: Uint8Array, percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const stream = entry.internalStream('uint8array');
    stream
      .on('data', (chunk, metadata) => {
        try {
          onChunk(chunk, metadata.percent);
        } catch (err) {
          stream.pause();
          reject(err);
        }
      })
      .on('error', () => reject(new KmzReadError('The KMZ is damaged or incomplete.')))
      .on('end', () => resolve())
      .resume();
  });
}

async function readPlainFile(file: File, onChunk: (chunk: Uint8Array, percent: number) => void) {
  const reader = file.stream().getReader();
  let bytesRead = 0;

  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    bytesRead += part.value.length;
    onChunk(part.value, (bytesRead / file.size) * 100);
    // Reads can resolve back to back without ever letting the page repaint
    await new Promise(resolve => setTimeout(resolve));
  }
}

/** Reads all points of a KMZ or KML. `onProgress` gets whole percents. */
export async function readKmzPoints(file: File, onProgress: (percent: number) => void): Promise<KmzData> {
  const collector = new PointCollector();
  let lastPercent = -1;

  const onChunk = (chunk: Uint8Array, percent: number) => {
    collector.push(chunk);
    const rounded = Math.floor(percent);
    if (rounded !== lastPercent) {
      lastPercent = rounded;
      onProgress(rounded);
    }
  };

  // Look at the content, not the extension: every zip starts with "PK"
  const isZip = (await file.slice(0, 2).text()) === 'PK';
  if (isZip) await readZipEntry(await openZip(file), onChunk);
  else await readPlainFile(file, onChunk);

  return collector.finish(file.name);
}
