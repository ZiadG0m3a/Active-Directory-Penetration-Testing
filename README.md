# Active Directory Penetration Testing

An interactive map: nodes connected by lines, with notes behind each node.

Live page: https://ziadg0m3a.github.io/Active-Directory-Penetration-Testing/

## Add a node

All content is in [`data/map.json`](data/map.json). Add an entry to `nodes`:

```json
{
  "id": "my-node",
  "title": "My node",
  "group": "one",
  "notes": "Notes in **Markdown**. Use \n for a new line.",
  "links": [{ "title": "Reference", "url": "https://example.com" }]
}
```

Connect it with an entry in `edges` (`label` is optional):

```json
{ "from": "a", "to": "my-node", "label": "option 3" }
```

- `id` must be unique. It is also the node's link: `#node=my-node`.
- `group` must match an `id` in `groups`, where names and colors are set.
- `notes` and `links` are optional.

## Check and preview

Needs [Node.js](https://nodejs.org), nothing to install.

```
node scripts/validate.mjs
node scripts/serve.mjs
```

Then open http://localhost:8000/. Opening `index.html` directly does not work, because browsers block loading the JSON file that way.

## Publish

```
git add data/map.json
git commit -m "Update map"
git push
```

GitHub Pages updates in a minute or two. This repo is public: keep client names, real hosts and credentials out of it.

## Keys

`/` search, arrow keys and Enter to pick a result, Esc to close.
