// Shared by the page and scripts/validate.mjs. Returns a list of problems.
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim() !== '';

export function validateMap(map) {
  if (!isObject(map)) return ['The file must contain one JSON object.'];
  const errors = [];
  for (const key of ['groups', 'nodes', 'edges']) {
    if (!Array.isArray(map[key])) errors.push(`"${key}" must be a list.`);
  }
  if (errors.length) return errors;

  const collect = (list, name, check) => {
    const ids = new Set();
    list.forEach((item, i) => {
      const at = `${name}[${i}]`;
      if (!isObject(item)) return errors.push(`${at} must be an object.`);
      if (!isText(item.id)) errors.push(`${at} needs an "id".`);
      else if (ids.has(item.id)) errors.push(`${at} repeats the id "${item.id}".`);
      else ids.add(item.id);
      check(item, isText(item.id) ? `${at} ("${item.id}")` : at);
    });
    return ids;
  };

  const groups = collect(map.groups, 'groups', (g, at) => {
    if (!isText(g.label)) errors.push(`${at} needs a "label".`);
    if (!/^#[0-9a-f]{6}$/i.test(g.color)) errors.push(`${at} needs a "color" like "#5aa9e6".`);
  });

  const nodes = collect(map.nodes, 'nodes', (n, at) => {
    if (!isText(n.title)) errors.push(`${at} needs a "title".`);
    if (!groups.has(n.group)) errors.push(`${at} uses the unknown group "${n.group}".`);
    if (n.notes !== undefined && typeof n.notes !== 'string') errors.push(`${at}: "notes" must be text.`);
    if (n.links === undefined) return;
    if (!Array.isArray(n.links)) return errors.push(`${at}: "links" must be a list.`);
    n.links.forEach((l, i) => {
      if (!isObject(l) || !isText(l.title) || !/^https?:\/\//i.test(l.url)) {
        errors.push(`${at}: links[${i}] needs a "title" and an http(s) "url".`);
      }
    });
  });

  map.edges.forEach((e, i) => {
    const at = `edges[${i}]`;
    if (!isObject(e)) return errors.push(`${at} must be an object.`);
    for (const end of ['from', 'to']) {
      if (!nodes.has(e[end])) errors.push(`${at}: "${end}" points to the missing node "${e[end]}".`);
    }
    if (e.from === e.to) errors.push(`${at} connects "${e.from}" to itself.`);
    if (e.label !== undefined && typeof e.label !== 'string') errors.push(`${at}: "label" must be text.`);
  });
  return errors;
}
