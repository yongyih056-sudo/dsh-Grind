<p align="center">
  <img src="docs/readme/banner-en.webp" width="100%" alt="DSH-Grind. Understanding is earned. From the tutor's first stroke to you explaining it back.">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/DeepSeek_Harness-%E2%89%A5_0.3.0--rc.2-3f64e8" alt="Needs DeepSeek Harness 0.3.0-rc.2 or later">
  <img src="https://img.shields.io/badge/version-0.4.2-e8862a" alt="Version 0.4.2">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-14203f" alt="Code under the MIT license"></a>
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="docs/guide.md">User guide (Chinese)</a> · <a href="CHANGELOG.md">Changelog (Chinese)</a> · <a href="CONTRIBUTING.en.md">Contributing</a> · <a href="README.md">中文</a>
</p>

DSH-Grind is a learning plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Tell it what you want to learn and it asks a few questions to see where you are, plans a course, then teaches it lesson by lesson on a whiteboard, writing and drawing while it talks.

When something doesn't make sense, press "Circle it", circle the spot on the board and ask. You can also select a line of text and ask about that. Take notes right on the board with a pen, a highlighter, an eraser or typed text, and save or print the board when the lesson ends. After a lesson you can swap places: you explain it, and the tutor points out what you got wrong.

<p align="center">
  <img src="docs/readme/hero-en.webp" width="880" alt="The tutor explains how a gradient travels back through a network: the layers, a curve, a formula. The student circles σ′ in the formula and the tutor answers about σ′.">
</p>

<sub>The recordings on this page show the plugin's real interface, trimmed for length. The lessons, answers, textbook and papers in them were written in advance as demo material. The sample book and papers are in Chinese.</sub>

## Features

### Guess before it draws

Before some figures, the tutor asks whether you want to sketch it yourself first. If you do, the real curve is drawn over yours and the gap is shaded. There is no score, and "Just listen" skips it.

<p align="center"><img src="docs/readme/guess-en.webp" width="820" alt="The student draws a straight line. The tutor draws the real curve and the gap between them is shaded."></p>

### Now you teach

This is the Feynman technique. When a lesson ends you can choose to teach it back. The notes are put away, and you explain the lesson from its figures and a few numbers, out loud or by typing, to a tutor who acts as if it never learned any of it. It then marks which of your sentences were right and which weren't, circles the wrong ones on the figure, and tells you what you left out.

In the recording, the student says the gradient shrinks because the early layers don't matter. The tutor's correction is that every layer multiplies it by 0.25 at most.

<p align="center"><img src="docs/readme/teach-en.webp" width="820" alt="The student points at the curve and says the gradient shrinks because the early layers don't matter. The tutor circles the spot and notes that every layer multiplies by 0.25 at most."></p>

### Past papers

Drop in old exam papers as PDFs or phone photos. DSH-Grind cuts out each question and the tutor sorts them by topic, so you can see how often each topic came up and choose which ones to review. If a question is in the wrong stack you can move it, or tell the tutor something like "merge gradient descent and backpropagation".

It counts what has been asked before. It doesn't predict the next exam.

<p align="center"><img src="docs/readme/exam-en.webp" width="820" alt="22 questions from two machine learning finals, stacked into 5 topics. One sentence from the student merges two stacks. Opening a stack shows the original questions."></p>

### Your own textbook

PDF, Word, PowerPoint, Markdown, plain text and photos all work. Tick the chapters you want and the course follows the order of the book. During a lesson the page itself is on the board, and the tutor underlines the original text. You can circle the book's figures and ask about those too. Markdown and text files have no pages to show, so the tutor writes the line or formula it needs on the board.

If you don't have a book, choose "Find me a book" when a course starts. It picks a few from a list of 155 (60 of them in Chinese) to suit your level and time, and says which chapter to start with, what you should know first and where to get it. You download the file yourself and drop it in.

<p align="center"><img src="docs/readme/book-en.webp" width="820" alt="The student ticks chapter two of a philosophy textbook. The tutor puts the page on Hume on the board and highlights it. The student circles the billiard balls in the book and the tutor explains them."></p>

Notes in Obsidian? Choose "Import from Obsidian" and pick a few notes or a whole folder from your vault; they become text material (the same kind as dropping a `.md` file), one chapter per note, keeping wikilinks and frontmatter titles and tags. Formulas and code stay as written and images become placeholders; books converted from a PDF can skip the garbled lines at the top. Obsidian does not need to be running. Available in versions after 0.4.2.

### Experiments

When a lesson reaches a topic that has one, the tutor puts an experiment on the board. For gradient descent it's a curve and a ball, and you set the learning rate: keep it small and the ball closes in on the minimum, set it to 2.2 and it bounces further away each time. Some ask you to mark where you think things will end up before they run.

There are 426 experiments. Most are in computing, maths and physics, with a set for engineering: beams, sampling and filtering, the power grid, mechanical drawings, microcontrollers and networking. Others cover circuits, motors and chips, such as why an induction motor starts with no load but stalls with one, and how current still flows through a pinched-off MOSFET channel. Version 0.4.1 added 33 more: solid parts you can turn next to their three views and sections, university physics, algorithms, quantum optics and statistical physics. For example, pause a network transmission just as the sender finishes and check how many bytes have reached the receiver. Positions and readings are computed from the formulas in code. The formulas, ranges and sources are listed in [docs/labs](docs/labs) (in Chinese).

### Circuit diagrams

For DC circuits the tutor draws the diagram from the problem, including switches, ammeters, voltmeters and bridges. It can open a branch while it talks and the currents on the diagram change. Choose "Experiment" to rewire it or change a resistor yourself. If you raise your hand afterwards, the tutor sees your version.

Quiz questions that need a diagram come with one. It shows no readings until you answer, then walks through the solution on the diagram. The diagram stays with the question in your missed questions and later reviews.

### Read a paper

Choose "Read a paper" and drop in the PDF. It asks why you're reading it, how well you know the field and how much time you have, and teaches accordingly: someone who is curious, someone with an exam and someone who wants to build it get different lessons. If you're missing some background, it covers the parts you need first. Figures, tables and formulas are cut out of the paper and put on the board, and you can circle them to ask.

### Figures you can drag

Vectors, tangents, lasers, bulb circuits and small molecules can be moved by hand. The angle of a refracted ray and the current in a circuit are computed from the formulas in code.

To ask something in the middle of a lesson, press "Raise hand" and type it, or pick one of the questions on the board. The last clip is about Plato's cave: picking the question about the fire going out puts the fire out, and the shadow on the wall disappears with it.

<p align="center"><img src="docs/readme/live-en.webp" width="820" alt="Dragging the vector u until 2u + v lands on (3, 2). Sliding a tangent to where the derivative is 0. Asking what happens if the fire goes out, and the shadow in Plato's cave disappears."></p>

### Planning and review

Pick one first: a quick understanding, long-term study, exam review, or reading a paper. After a few multiple-choice questions the tutor lays out a route with what to study each day and how long each lesson takes. You can add, remove or move lessons yourself, or tell the tutor what to change. Nothing starts until you confirm it.

If the exam is only hours away, choose exam review and then Sprint, and say how many hours you have in all. The tutor lists which parts to go over first, roughly what each is worth and how long it takes, and sets aside what does not fit. You can swap parts. It also works if you never took the course.

Each lesson has a short quiz. Questions you have answered come back after 1, 3, 7, 14 and 30 days, and missed ones the next day.

There are three teaching styles. All of them lead up to things first and teach the proper terms; they differ in the words they use. For opportunity cost, it would go roughly like this (a sketch; in a real lesson the tutor writes its own):

- Straight in: resources are limited, so choosing one thing means giving up others, and the price alone misses that cost. The value of the best option you give up is the opportunity cost. Go to a free concert instead of a shift that pays 200, and its opportunity cost is 200.
- Easy start: there's a free concert on Saturday afternoon. At the same time the shop needs someone, and the shift pays 200. You go to the concert and spend nothing, but the 200 you could have earned is gone. That is a cost too, and it's called the opportunity cost.
- By the book: opportunity cost is defined as the value of the highest-valued alternative given up when a choice is made. It applies when the options exclude each other. Next, line by line, the cost of each extra unit.

You can write your own request instead, and switch partway through. The change applies to whatever hasn't been prepared yet.

### Other things it does

- Puts a real photo on the board when that helps (a snowflake, for example), with author and source.
- Keeps a page of notes for each lesson, and one cheat sheet per course with key points and missed questions. You can cover the key points to test yourself.
- Saves a lesson as a single web page. Whoever you send it to can play it without DSH and without a connection. Book pages, papers and your questions are left out, but anything the tutor says about your answers stays in, so listen to it once before you send it.
- Saves a planned course as a file. Whoever you send it to adds it to their own DSH-Grind and gets the same course from lesson 1. Your answers, progress and books are not in the file.
- Checks itself when you press "Is this wrong?", and crosses out and rewrites anything that was.
- Starts a course from a chat answer or an open file in DSH.

The interface is available in English and Chinese.

## Install

You need DSH `0.3.0-rc.2` or later. Word, PowerPoint, scans and photos need `0.3.0-rc.5`; on older versions, save Word and PowerPoint files as PDF. On DSH 0.4, use DSH-Grind 0.2.4 or later; with older versions, new courses end up in the session list on the left. On DSH 0.4.1, including `0.4.1-alpha.1`, use DSH-Grind 0.4.2 or later; with older versions, new courses won't run.

1. In DSH, open the plugins page from the left sidebar and choose to add a plugin.
2. Enter `@yongyih056/dsh-grind` (the package name of this fork; it is not the official `dsh-grind` on npm), or the repository URL `https://github.com/yongyih056-sudo/dsh-Grind`. This step needs a connection.
3. Enable it. A learning entry shows up in the sidebar after a few seconds.

<details>
<summary>If installing by name doesn't work, use the downloaded package</summary>

1. Download `dsh-grind-0.4.2.tgz` from [Releases](../../releases). Don't unpack it.
2. Copy the path of the file.
   - Mac: select it in Finder and press `Option + Command + C`.
   - Windows: hold `Shift`, right-click it and choose "Copy as path". After pasting, delete the quotation marks at both ends.
3. Paste the path into the same box, install and enable it.

</details>

The home page has a one-minute sample lesson. It was written in advance and doesn't call a model, so it costs nothing to try.

If the plugin is installed but never runs and no learning entry shows up, it was probably installed from the repository address before 28 December 2026, when the repository had no built files. Uninstall it and install it again.

If the download turned into a `.tar`, your browser unpacked it; use another browser. If you have `dsh-diagnostic-tutor` (DSH-Grind's old name) or `dsh-whiteboard-lecture`, uninstall it first. Anything numbered `2.0.0-beta` is older than 0.4.2, because the numbering restarted at 0.1.0; uninstall that first too.

Finish your lesson before updating. Open the notice at the top right of Learn, check the version and choose Update. Quit and reopen DSH if asked.

If installation fails, DSH or the plugin will try to restore the previous version. Check the Plugins page. If DSH-Grind is missing, install `@yongyih056/dsh-grind` again. Courses are stored separately on this device.

Version 0.3.2 and earlier don't have this button, so you need to update by hand once: uninstall the old version (0.2.4 and earlier are listed as "Grind"), install the new one, then quit DSH completely and open it again, or you'll still see the old one.

Courses you started earlier can use the new way of teaching too, so there's no need to delete them. Lessons you haven't heard switch by themselves; openings the tutor had already written are rewritten, which uses a little of your quota. If you're partway through a lesson, it asks whether to change the rest. A lesson you've finished can be taught again, for about the cost of one lesson, and the old version stays available. It also asks before it reorders lessons you haven't taken.

To quit completely:

- Mac: press `Command + Q`.
- Windows: closing the window only hides it. Find the DSH icon at the bottom right of the screen (click the small arrow there if you don't see it), right-click it and choose "Quit DeepSeek Harness".

## FAQ

**Does it cost anything?**

The plugin is free. Questions, planning, lessons and answers run on the model you picked in DSH and count against your own quota. To keep courses on a different one, choose it under “Model” at the top right of the home page; new courses will use it. You can then set two reasoning efforts: one for planning and preparing lessons, one for replies. The default voice is the one built into your computer, which is free.

You choose whether to use each paid option.

- The DeepSeek voice is charged to your DeepSeek balance, well under 1 yuan per lesson.
- DeepSeek transcription, when you teach out loud, is also charged to your balance, under 0.02 yuan a minute. It's free if you have the local model for voice input installed in DSH.
- Asking a model to read scans and photos uses your own quota. On a Mac you can use the system's text recognition for free, with more mistakes in formulas and small print.
- DeepSeek bills successful requests for [search](https://api-docs.deepseek.com/guides/search/) and [page retrieval](https://api-docs.deepseek.com/guides/fetch/). Each currently costs about ¥0.005. See the linked pricing for details. Use DSH 0.4 or later and sign in to DeepSeek or set an API key.
- Pasting a public link or choosing from the guide incurs no search fee. Pages that require a login or scripts may fail to load. You can save an accessible page as a PDF and add the file.

**Where do my books and records go?**

They stay on your computer. I don't receive any of it.

Opening the home page checks npm for the plugin version, falling back to npmmirror if needed. This check sends no topic, books or learning records. Reading a public link connects directly to the website. Paid searches and page requests send the query or URL shown next to the button to DeepSeek.

What you say in a lesson goes to the model you chose, like any other chat. Textbook pages are sent only as the tutor reads them. Questions from past papers are all sent, because they have to be sorted by topic. Only the scanned pages you ask it to read are sent. With the DeepSeek voice, the words the tutor speaks go to DeepSeek; if you teach out loud without a local transcription model, so does your speech. Looking up photos sends a few English search words to Wikipedia and Wikimedia Commons, and you can turn that off in the whiteboard settings.

**Can it read scanned books or phone photos?**

Yes, a model reads the characters from the image. If the one you normally use can't see images, you get a list of ones that can and pick one just for this. Expect some misread characters, mostly in formulas and small print. A single PDF can be up to 120 MB; split anything larger.

**Does it get things wrong?**

Yes. Check anything important against your textbook.

**Does it run on Windows and Linux?**

People use it on Windows. Versions up to 0.2.0 couldn't open textbooks or past papers there, so install the latest, 0.4.2. Linux should work, but I haven't heard from anyone who has tried.

## Known issues

- Only a small part has been tried with the real DeepSeek: planning a few long courses, several lessons in machine learning and linear algebra, guessing first, circling, one experiment and teaching back. Reading papers, finding a book, textbooks, past papers and the other 425 experiments have only been tried with material I made up and a fake tutor.
- Reading scans and photos hasn't been tried with a real model either. Start with a page or two.
- A whole course from start to finish has only been taken on a Mac.
- When a table and a figure disagree, the tutor is sent back to fix it. After two failed tries the lesson goes on anyway, so you aren't left waiting. Numbers it says aloud or puts in a question aren't checked yet.
- Saved lessons leave out the questions you asked and the tutor's answers to them. They haven't been tried on phones, so open them on a computer.

## Feedback

Please [open an issue](../../issues/new/choose) if something breaks, with a screenshot if you can. I'd also like to know if the tutor was too shallow, too deep or too wordy.

There is a [WeChat group](images/wechat-group.png), mostly in Chinese. The QR code is valid until January 5, 2027.

To work on the code, start with [Contributing](CONTRIBUTING.en.md). The code here is sometimes newer than the released package; the [changelog](CHANGELOG.md) (in Chinese) says what changed.

## License and credits

The code is under the [MIT](LICENSE) license.

The illustrations are derivative works and are not covered by MIT. That includes the tutor in the banner and recordings. The original character 溟月 is by 上善无形 and the DeepSeek whale girl design is by [ZipZipPipe](https://space.bilibili.com/4168597), both on Bilibili. They are used under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial only. Details are in the [art credits](src/client/ui/art/README.md) (in Chinese).

PDF reading uses Mozilla's [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0); the full license ships as `lib/book-reader.LICENSE`. Everything else is listed in [NOTICE](NOTICE).

DSH-Grind is not affiliated with or endorsed by DeepSeek.
