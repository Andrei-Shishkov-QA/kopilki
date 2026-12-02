// Документ Firestore из REST API ({ name, fields: { x: { stringValue } } }) → обычный объект.
// id записи — последний кусок name (как doc.id в приложении).
export function value(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
export function fields(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = value(f[k]); return o; }
export function fromFirestore(doc) { return { ...fields(doc.fields), id: String(doc.name || '').split('/').pop() }; }
