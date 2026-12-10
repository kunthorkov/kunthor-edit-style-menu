// Temporary helper: replies in Telegram to whoever messaged the bot, telling them their chat ID.
// Shows nothing private on the page. Remove after TELEGRAM_CHAT_ID is set.
module.exports = async (req, res) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return res.status(500).send('TELEGRAM_BOT_TOKEN is not set in Vercel.');
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
    const j = await r.json();
    if (!j.ok) return res.status(500).send('Telegram said the bot token is not valid. Check TELEGRAM_BOT_TOKEN in Vercel.');
    const chats = new Map();
    for (const u of j.result || []) {
      const c = (u.message || u.edited_message || {}).chat;
      if (c && c.type === 'private') chats.set(c.id, c);
    }
    if (!chats.size) return res.status(200).send('No messages found. Open your bot in Telegram, send "hi", then reload this page.');
    for (const id of chats.keys()) {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: id, text: `Your chat ID is: ${id}\n\nSend this number to Claude.` }),
      });
    }
    return res.status(200).send('Done. Check your bot in Telegram: it sent you your chat ID.');
  } catch (e) {
    return res.status(500).send('Could not reach Telegram. Try again in a minute.');
  }
};
