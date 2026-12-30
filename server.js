const express = require('express');
const path = require('path');
const { BOARDS } = require('./src/boards');
const adapters = require('./src/adapters');
const captchaSessions = require('./src/captchaSessions');
const status = require('./src/boardStatus');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Board directory (frontend dropdown isi se banta hai) — always from memory
app.get('/api/boards', (req, res) => res.json(status.boards()));

// Read once a day by .github/workflows/health.yml, which e-mails when a board breaks
app.get('/api/health', (req, res) => res.json(status.health()));

// Captcha relay: fetches the board's captcha image and opens a session
app.get('/api/captcha', async (req, res) => {
  const adapter = adapters[req.query.board];
  if (!adapter || !adapter.startSession) {
    return res.status(404).json({ status: 'error', message: 'This board does not use a captcha' });
  }
  try {
    const { data, image } = await adapter.startSession();
    const sessionId = captchaSessions.create(req.query.board, data);
    res.json({ sessionId, image });
  } catch (err) {
    res.status(502).json({ status: 'error', message: 'Could not load the captcha from the board website: ' + err.message });
  }
});

// Single result lookup
app.get('/api/result', async (req, res) => {
  const { board, exam, rollNo, captcha, sessionId } = req.query;
  if (!board || !rollNo) {
    return res.status(400).json({ status: 'error', message: 'Both board and rollNo are required' });
  }
  const adapter = adapters[board];
  if (!adapter) {
    const info = BOARDS.find((b) => b.id === board);
    return res.status(404).json({
      status: 'unsupported',
      message: 'Direct lookup is not available for this board yet. Please use the official website.',
      resultUrl: info ? info.resultUrl : null,
    });
  }
  try {
    let session = null;
    if (adapter.needsCaptcha) {
      session = sessionId ? captchaSessions.get(sessionId) : null;
      if (!session || session.board !== board) {
        return res.json({
          status: 'badcaptcha',
          board,
          rollNo,
          message: 'The captcha session has expired — please enter the code from the new image',
        });
      }
    }
    const result = await adapter.lookup({ exam, rollNo: String(rollNo).trim(), captcha, session });
    res.json(result);
  } catch (err) {
    status.lookupFailed(board, err);
    res.status(502).json({
      status: 'error',
      // technical detail helps nobody on result day; it stays in the server log
      message: err.offline ? err.message : "The board's own website is not answering right now. This is common on result day. Please try again in a few minutes, or use the options below.",
    });
    console.error(`${board}: ${err.message}`);
  }
});

app.listen(PORT, () => {
  status.start();
  console.log(`EIK Result Hub running at: http://localhost:${PORT}`);
});
