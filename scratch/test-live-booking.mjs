import crypto from 'crypto';

const secret = 'robots-helper-webhook-secret-2026';
const url = 'https://robots-helper-two.vercel.app/api/webhooks/calcom';

async function testBookingCreated() {
  const payload = {
    triggerEvent: 'BOOKING_CREATED',
    payload: {
      uid: 'test-booking-' + Date.now(),
      title: 'Automated Test Booking',
      startTime: new Date(Date.now() + 3600000).toISOString(),
      endTime: new Date(Date.now() + 7200000).toISOString(),
      type: 'Discovery Call',
      attendees: [
        {
          name: 'Rommel Test Client',
          email: 'rommeltima07@gmail.com',
          timeZone: 'Asia/Manila'
        }
      ],
      responses: {
        company: 'Robots Helper Team'
      }
    }
  };
  const body = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  console.log('Sending test BOOKING_CREATED to:', url);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-cal-signature-256': signature,
    },
    body,
  });
  console.log('Status:', res.status, res.statusText);
  const json = await res.json();
  console.log('Response:', json);
}

testBookingCreated();
