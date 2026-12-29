# 15. A table is CSV

**Decided:** a table is an item of type `table`. Its `text` is CSV, the first line naming the columns. Only what the cells cannot say is kept beside it, in `cols`, by column name: a kind someone chose, or a sum or count under a column. Kinds are otherwise guessed from the cells. Sorting reorders the rows themselves.

**Why:** everyone can read it. It is plain in the canvas file and in git, short for agents, and `edit` can change one cell with find and replace. CSV has rules for commas, quotes and line breaks. A Markdown pipe table has none for a line break, and costs more to read. A list of objects in JSON would repeat every column name on every row.

**Along arrows:** a table sends `rows`, one object each, and every column as a list under its name when the name is a plain one. It is worked out from the text, so nothing more is saved. The 20,000 characters of [decision 7](0007-arrows-carry-values.md) count here too. A bigger table sends the first rows that fit, and says so under itself.

**What it costs us:** renaming a column in the file by hand drops what was chosen for it. A sort cannot be turned off, only undone. A row is one line only when no cell has a line break.
