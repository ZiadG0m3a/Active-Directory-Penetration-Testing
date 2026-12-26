# Active Directory Penetration Testing

An interactive map of the AD attack lifecycle: nodes connected by lines, with
**runnable commands** behind each node. Click a node to see its commands.

**▶ [Open the live map](https://ziadg0m3a.github.io/Active-Directory-Penetration-Testing/)**

> Educational / authorized testing only. Run these only against systems you own
> or are explicitly contracted to assess.

## Placeholders

Commands use angle-bracket placeholders you replace before running:

```
<cidr>    network range, e.g. 10.0.0.0/24
<dc-ip>   DC address        <dc-host>  dc01.corp.local
<domain>  corp.local        <target>   host IP / name
<user> <pass> <nthash>      <attacker-host>  your IP
```

## Add a node

All content is in [`data/map.json`](data/map.json). Add an entry to `nodes`:

```json
{
  "id": "my-node",
  "title": "My node",
  "group": "one",
  "notes": "Intro line.\n\n```bash\nnetexec smb <dc-ip> -u <user> -p <pass> --shares\n```",
  "links": [{ "title": "Reference", "url": "https://example.com" }]
}
```

Connect it with an entry in `edges` (`label` is optional):

```json
{ "from": "a", "to": "my-node", "label": "option 3" }
```

- `id` must be unique. It is also the node's link: `#node=my-node`.
- `group` must match an `id` in `groups`, where names and colors are set.
- `notes` and `links` are optional. `notes` is Markdown; wrap commands in
  ```` ``` ```` fences. Use `\n` for newlines inside the JSON string.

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

When the repo is public and Pages is on, the live page updates in a minute or two. Keep client names, real hosts and credentials out of it.

## Keys

`/` search, arrow keys and Enter to pick a result, Esc to close.
