/** RFC 6266 / 5987 Content-Disposition with an ASCII fallback and a UTF-8 name. */
export function attachmentHeader(filename) {
  const fallback = filename.replace(/[^A-Za-z0-9._ -]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
