import crypto from 'crypto';

const secret = 'robots-helper-webhook-secret-2026';
const url = 'https://robots-helper-two.vercel.app/api/webhooks/calcom';

async function testLiveWebhook() {
  const payload = {
    triggerEvent: 'PING'
  };
  const body = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  console.log('Sending PING to:', url);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cal-signature-256': signature,
      },
      body,
    });
    console.log('Status:', res.status, res.statusText);
    const text = await res.text();
    console.log('Body:', text);
  } catch (err) {
    console.error('Fetch error:', err);
  }
}

testLiveWebhook();
