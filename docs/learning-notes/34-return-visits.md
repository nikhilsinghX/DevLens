# Milestone 34 · Return visits and learning progress

## Two-minute demonstration

1. Choose **Try example** and **Save repository** on the public site. The sample remains available without GitHub.
2. Open **Source**, select line 6 of index.html, choose **Extend**, then select line 8. Choose **Bookmark selection**. Without a selected range the bookmark defaults to the first line.
3. Open **Overview** and start the walkthrough. Choose main.py for the entry question, advance and request a hint. Leave via **New repository**. Skipping or closing the guide explicitly discards practice for that revision.
4. Refresh the homepage. Expand **Reading library** and choose the **Resume** link. The second question should reappear with one check solved. Follow the source bookmark to see the highlighted range.
5. Remove an entry. Try **Clear reading library** followed by **Keep library**. Choose **Confirm clear** to delete the four categories. A subsequent visit can create a new recent entry.
6. For the local edition, open a ready project from History and use the same controls. The original local database snapshot must remain available.

## What is saved?

| Category | Trigger | Return location |
| --- | --- | --- |
| Recent projects | Open a supported project or select source | Last source location, otherwise summary |
| Saved repositories | Save repository | Summary at that revision |
| Source bookmarks | Bookmark selection | File and inclusive line range |
| Learning progress | Practice a question, request a hint or advance | Overview with the last practiced folder and step |

The ten most recently visited distinct revisions appear first within Recents. Revisiting one moves it to the front. Older visits can expire without removing explicit saves. A repository can have multiple bookmarks. Practicing another folder replaces the previous practice record for that revision.

## Follow one bookmark through the implementation

### 1. Identity

The public app in frontend/web/main.tsx supplies the repository and full Git commit identifier. The list displays a short prefix. Branches move, so an unresolved HEAD cannot receive a permanent bookmark. The sample has a special demo identity. Local Importer.tsx uses the analysis ID, which identifies the exact PostgreSQL snapshot even across multiple imports of the same repository.

### 2. Selection

A source reader reports the path and first and last line. The Library component receives that selection only when viewing source. Numeric file IDs can vary between imports. Using a path allows the reader to find the correct file in a reloaded snapshot. An explicit bookmark keeps its own range while the recent entry follows later selections.

### 3. Persistence

In frontend/components/Library.tsx the Identity type describes the repository and revision, Span describes a selection and LibraryItem identifies the record kind. React state drives the display. Browser localStorage keeps the data after a reload. Values in localStorage are strings, so JSON.stringify serializes the array and JSON.parse reads it back.

The key is devlens:library:v1. Updates read and validate the latest array, replace duplicates and write back the result. Removing the last item removes the key. Validation checks kinds, identity formats, positive ordered ranges and lesson index bounds. A permission error or full store produces a warning. Clearing can recover from malformed JSON because that operation bypasses parsing.

### 4. Refreshing the list

A custom event updates the current document after a write. The browser storage event refreshes the list in another tab on the same origin. React effects remove listeners when a component unmounts. Concurrent writes can overwrite one another. This is device and browser storage, with no account, cloud backup or cross-device sync.

### 5. Restoring a revision

The library uses the existing navigation helper to encode fields in a hash link. A different active revision shows a warning. Public restoration requests the saved commit directly, bypassing the current default branch. A local link requests the stored analysis ID. Restoration checks the path and line bounds. If the snapshot is inaccessible, a file is missing or the selected lines are unavailable, DevLens reports the problem. To migrate a bookmark, open the new revision and verify the code before saving a new selection.

### 6. Learning progress

LocalGuide passes the snapshot identity to StudyGuide. The public edition supplies its commit identity directly. StudyGuide compares the sorted loaded paths before restoring a practice folder. The same commit can yield different subsets of files when a request fails. Restoring the old folder in that case can hide relevant setup clues.

Walkthrough checks scope, loaded paths, lesson count, titles and evidence locations before reusing the saved score. The stored progress includes a question index and arrays of solved, retried, hinted and skipped question indices. A changed lesson structure starts fresh. The next practice action replaces the old record. Writes happen on learning actions, so rendering an idle walkthrough does not silently recreate cleared progress.

### 7. Deletion and privacy

Individual removal targets a single record. Clearing the library asks for confirmation and resets active practice. It removes only the library key. Local database snapshots, the older last-snapshot preference, chat history, browser history and unrelated settings remain separate. The reading library keeps repository names, paths, revisions, lesson metadata and positions. It does not store source bodies or credentials. Paths and project names can still be sensitive on shared devices.

## Reproduce the checks

From frontend with dependencies and Edge installed, run the following commands.

~~~powershell
npm.cmd run check
npm.cmd run build:web
node library.test.mjs
node public.test.mjs
node demo.test.mjs
node compatibility.test.mjs
node zoom.test.mjs
~~~

Set LOCAL_WORKSPACE=1 for node library.test.mjs with the local server running on port 3000 and a ready Python snapshot. Unset it and set SITE to test the deployed public app. The tests use fresh browser contexts. Clearing the test library leaves the user's normal profile untouched.

The public library suite simulates a GitHub branch moving from commit A to B. It verifies that reopening the bookmark requests A, restores the two selected lines and handles a missing path. The bundled example checks progress after refresh. Local tests verify the original snapshot and lesson hint. Other checks cover removal, cancellation, confirmed clearing, preservation of unrelated data and recovery from corrupt JSON. The broader public suite covers unavailable revisions, denied storage and changed folder coverage. GitHub Actions runs the public tests with Chromium.
