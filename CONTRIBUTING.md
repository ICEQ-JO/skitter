# Contributing

Everyone is welcome. Fix something, add something, or open an issue about what annoys you.

1. Fork the repo and branch from `staging`.
2. `npm install`, then `npm start`. To work on the look, run `npm run serve` in one terminal and `npm run dev` in another.
3. Run `npm run check` and `npm test`.
4. Open a pull request into `staging`. Say what changed, with a picture if you can see it.

A fix or a small improvement can go straight to a pull request. For a new feature, a new dependency or a change to how something works, open an [idea](https://github.com/ICEQ-JO/skitter/issues/new?template=idea.yml) first so we can agree on it.

Using an agent is fine. [AGENTS.md](AGENTS.md) is written for it. You are still the author, so try the change yourself and keep the description short.

## Gallery

A gallery entry is one canvas other people can put on theirs.

1. Make the canvas in Skitter. One canvas. Do not invent facts or numbers.
2. Share it and save the file as `gallery/<name>/canvas.html`. The name is lowercase letters, numbers and dashes.
3. Add `picture.png`, a picture of that canvas, and `line.txt`, one line about it.
4. Open a pull request.

Every entry is reviewed. A frame can load a picture from the web, so a frame in an entry has to be looked at before it is merged.

## How a change reaches people

| Where | What it is |
|---|---|
| `staging` | The next version. Changes meet here and get tried |
| `main` | The version people have |
| A tag, such as `v0.2.0` | GitHub builds and tests the app on Linux, Windows and Mac and makes a draft release. Publishing it shows the update button in everyone's app |

To release: raise the version in `package.json` on `staging`, merge it into `main`, then `git tag v0.2.0 && git push origin v0.2.0`. Try the draft's files, then press Publish.
