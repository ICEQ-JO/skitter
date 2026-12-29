# 15. A worker is a card, and only a person runs it

**Decided:** a worker is an ordinary card with one more field, `job`. Its words are the job. Its arrows are all it knows. It runs in a thread of its own, when a person presses Run.

**Why**

- A card can be moved, linked, copied and drawn by agents already. An older Skitter shows it as a card.
- Every run costs the person's tokens. So nothing runs by itself: a worker only says that something changed since. Agents may draw one, never start one.
- It is told what its arrows bring, and not the rest of the canvas. That is cheaper, and you can see on the canvas what it knows.
- What comes in may be a document from anywhere. A worker may only add things and change what it made, so words in a document cannot make it touch the rest.

**What it costs us**

- An agent program starts fresh for each run, which takes a few seconds. At most three run at once.
- A worker does not know what is around it, unless you draw an arrow.
- What came in is remembered as a short stamp, so moving a thing is not a change, and a new word in it is.
