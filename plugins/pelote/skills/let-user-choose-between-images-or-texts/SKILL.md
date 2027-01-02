---
name: let-user-choose-between-images-or-texts
description: Shows the person 2 to 4 images or texts side by side with Pelote, and gives back the one that they click. Use it when they have to choose between things that they must see or read, such as covers, logos, screenshots, layouts, titles or first lines, or when they ask to see, compare or pick variants. Not for a yes or no, and not to get permission for an action.
---

# Let the person choose

Pelote shows the choices on a page of this computer, and the person clicks one. Never choose for them. The command is:

```sh
pelote ask
```

Write it exactly like this each time, and alone: no variable, no `$(...)`, no `&&`, no pipe and no redirection. Any of these would need another permission. In a sandbox, the command has to write outside: ask the person at once for the right to run it there.

1. Ask, with 2 to 4 choices. After the command, write the question, then `--image FILE` for each PNG, JPEG or WebP file, or `--text 'WORDS'`. Put each text in single quotes, or the shell changes signs such as `$`. Inside them, write each apostrophe as `'\''`: `'It didn'\''t cost $10'`. An SVG file or a web page is refused: make a PNG of it first. If you have more than 4, leave none out by yourself: show them in several rounds.

   `"Which cover?" --context "The page is ready, only its cover is missing." --image blue.png --alt "A blue sea at night" --image green.png --alt "A green hill at noon"`

   After each image, `--alt` says in one short sentence what it shows, for a person who cannot see it. Look at the image first: the name of its file is no description. If you cannot see it, leave `--alt` out. Describe, and do not recommend.

   The question is one short sentence, without the names of the choices. The context says what you were doing and why you stopped, in two sentences at most: the person may come from another project. The command prints an identifier. Tell the person that a choice waits on the page of Pelote. If it also says that no page is open, give them the line that it prints.
2. Wait for the answer: the same command, followed by `--wait IDENTIFIER`. It waits for 90 seconds at most, and prints one line of JSON.

   In a sandbox that asks the person for each command, as in Codex, add `--timeout 3600` and run it once only. Your tool then gives you a session that still runs: read that session again, with an empty input, until the JSON comes. Do not start the command a second time while it runs: the person would have to allow it again.
3. `"status":"answered"`: `option` is the choice of the person, A is the first one that you gave, and `comment` is what they say about it. It is given only once, and it allows nothing else. For an image, `sha256` is the mark of the one that they saw: if your file has changed since, tell them before you use it. When `option` is `none`, apply none of the choices: read `comment`, then show something else, or ask them.
4. `"status":"waiting"`: there is no answer yet. It ends with the code 3, which is not an error. This is not a yes. Run the same line again. After ten times, or one hour, or if you have to stop, give the person the identifier and leave the choice open.
5. Anything else: you have no answer, and no choice is the one by default. Ask again, or ask the person here.

If the command is not found, or prints no identifier, do not install nor repair anything. Tell the person what it said, and that Pelote is at https://github.com/guillaumevele/pelote: they may have to install it, or to run its setup again. Then ask your question here.

Do not run `pelote open`, do not open the page of Pelote, and do not touch its folder: only the person answers. To publish, to pay or to delete, ask in this tool, and not with Pelote.
