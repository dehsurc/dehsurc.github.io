# Q&A backend

The Q&A section (`qna.js`) stays hidden until `ENDPOINT` in `qna.js` is set.
To switch it on:

1. Make a new Google Sheet (any name), then **Extensions → Apps Script**.
2. Replace the editor's code with `Code.gs` from this folder and save.
3. Pick `setup` in the function menu and **Run**, and allow the permissions it
   asks for. This makes the 15-minute trigger that e-mails askers once their
   question is answered (the first question would make it too); the
   `questions` tab is made on first use.
   A standalone script (not opened from the sheet) works the same with
   `SHEET_ID` at the top of `Code.gs` set to the sheet's id.
4. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access
   **Anyone**. Copy the URL ending in `/exec`.
5. Put that URL in `ENDPOINT` at the top of `qna.js`, run `sh tools/check.sh`,
   commit and push.

Day to day, everything happens in the sheet:

- A new question sends you an e-mail and lands as a row with `approved`
  unticked. It is not on the page yet.
- Tick `approved` to publish it. Write in `answer` to answer it
  (`answered_by` defaults to Kyungmin Kim).
- If the asker left an e-mail, they get the answer by e-mail within 15 minutes.
  The e-mail column is never sent to the page.
- To take a question down, untick `approved` or delete the row.

After editing `Code.gs`, use **Deploy → Manage deployments → Edit → New
version** so the same `/exec` URL keeps working.
