import { RuleEvaluation } from '@/utils/annotationRules';
import { AnnotationRule, KmzPoint } from '@/utils/interfaces';

// Writes the filtered points as a KML for FlightHub's annotation import. Only
// folders, names, colours and positions: the original tables and icons stay out.

const collator = new Intl.Collator(undefined, { numeric: true });

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

function escapeXml(text: string): string {
  return text
    // Control characters are not allowed in XML, not even escaped
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"']/g, character => ESCAPES[character]);
}

// KML colours are alpha, blue, green, red
function toKmlColor(hex: string): string {
  const [, red, green, blue] = /^#(..)(..)(..)$/.exec(hex) ?? ['', 'ff', 'ff', 'ff'];
  return `ff${blue}${green}${red}`.toLowerCase();
}

function toPlacemark(point: KmzPoint, styleId: string): string {
  const position = [point.longitude, point.latitude];
  if (point.altitude !== null) position.push(point.altitude);

  return `      <Placemark>
        <name>${escapeXml(point.name)}</name>
        <styleUrl>#${styleId}</styleUrl>
        <Point>
          <altitudeMode>clampToGround</altitudeMode>
          <coordinates>${position.join(',')}</coordinates>
        </Point>
      </Placemark>`;
}

/** One folder per rule, in rule order. Rules without points are skipped. */
export function buildPointsKml(title: string, rules: AnnotationRule[], evaluation: RuleEvaluation): string {
  const groups = rules
    .map((rule, index) => ({
      rule,
      styleId: `rule-${index + 1}`,
      points: evaluation.results[index].matches
        .map(({ point }) => point)
        .sort((a, b) => collator.compare(a.name, b.name)),
    }))
    .filter(({ points }) => points.length > 0);

  const styles = groups.map(({ rule, styleId }) => `    <Style id="${styleId}">
      <IconStyle>
        <color>${toKmlColor(rule.color)}</color>
      </IconStyle>
    </Style>`);

  const folders = groups.map(({ rule, styleId, points }) => `    <Folder>
      <name>${escapeXml(rule.name)}</name>
${points.map(point => toPlacemark(point, styleId)).join('\n')}
    </Folder>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(title)}</name>
${[...styles, ...folders].join('\n')}
  </Document>
</kml>
`;
}

/** For example "Dock 10 2026-12-23.kml", without the characters Windows doesn't allow. */
export function buildKmlFileName(title: string, date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0'))
    .join('-');
  const name = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'points';
  return `${name} ${day}.kml`;
}
