const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

// XML 1.0 interdit la plupart des caractères de contrôle, même échappés
const escape = (value) =>
  String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[&<>"']/g, (char) => ENTITIES[char]);

function element(name, value) {
  if (value === null || value === undefined) return '';
  const content =
    typeof value === 'object'
      ? Object.entries(value)
          .map(([key, child]) => element(key, child))
          .join('')
      : escape(value);
  return `<${name}>${content}</${name}>`;
}

export const toXml = (name, value) => `<?xml version="1.0" encoding="UTF-8"?>\n${element(name, value)}\n`;
