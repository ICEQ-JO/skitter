// The asks for a map of a repo, for an agent that can read the code. Used by the MCP prompts and the home page.
export const mapAsk = (what = 'this repo') => `Map the code of ${what} on a Skitter canvas, with the skitter tools. Read the real code first: README, manifest, folders, then the files behind each card. Use only real names. Invent nothing, and leave out what you are not sure of.

1. Run git rev-parse --short=12 HEAD, git status --short and git remote get-url origin.
2. diagram on "<repo name>/map" (the name in the remote, else the folder), as an overview: 5 to 12 cards in 2 to 5 groups, and a short labelled arrow only where the code really connects two. A card is one line:
Name | what it does, under 12 words [open code](URL) {file: path/in/repo}
URL is https://github.com/owner/repo/blob/COMMIT/path (a folder: /tree/, GitLab: /-/blob/). Take owner/repo from the remote, never a user or token in it. In the URL write spaces as %20, ( as %28, ) as %29. COMMIT is HEAD if git branch -r --contains HEAD prints a branch, else git merge-base HEAD origin/HEAD. Leave the link out for a path that COMMIT does not have, and without a web remote.
3. write one note beside the title: id "made-from", text "Made from commit HEAD on DATE", plus "with changes not committed" if there are any.
4. Go one level down for up to 4 big parts: edit {id, inside: true} makes a canvas inside that card. diagram on it the same way, at most 10 cards. Deeper only if asked.
5. Give the link and one sentence.`

export const updateAsk = (canvas?: string) => `Bring the repo map on the Skitter canvas ${canvas ? `"${canvas}"` : '"<repo name>/map" (list finds it)'} up to date with the code. People may have worked on it: never move, recolor, delete or redraw what is there, and keep their words.

1. read it and the canvases inside its cards. The note "made-from" has the old commit. A card names its file in the fact "file".
2. Run git diff --name-status -M OLD HEAD. If git does not know OLD, say so and check which files exist.
3. Take the fact "change" off cards that have it. Then edit facts: {change: "changed"} on cards whose file or folder changed, {change: "gone"} on ones that no longer exist, and keep those cards. Moved file: also set the new "file" and link.
4. On changed cards only, fix words that are now wrong and point the link at the new commit, or the newest pushed one. The rest of the text stays exactly.
5. Add cards only for parts that are new since OLD, so what people deleted stays deleted. diagram just those, in a group named like the section they belong to, with {file: path, change: new}. Never give an existing card its own line; tie to it with arrow lines by id.
6. Put the new commit and date in "made-from". Reply with the link, and what is new, changed and gone.`
