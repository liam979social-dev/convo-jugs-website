const trackingForm = document.getElementById('tracking-form');
const trackingMessage = document.getElementById('tracking-message');
const trackingResult = document.getElementById('tracking-result');

trackingForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = trackingForm.querySelector('button');
  const payload = Object.fromEntries(new FormData(trackingForm));
  button.disabled = true;
  trackingMessage.textContent = 'Looking up your order…';
  trackingResult.replaceChildren();
  try {
    const response = await fetch('/api/orders/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const order = await response.json();
    if (!response.ok) throw new Error(order.error || 'Tracking is unavailable. Please try again.');
    trackingMessage.textContent = '';
    const label = document.createElement('strong');
    label.textContent = order.statusLabel;
    trackingResult.append(label);
    const lines = [`Order ${order.orderNumber}`, `Updated ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(order.updatedAt))}`];
    if (order.carrier) lines.push(`Carrier: ${order.carrier}`);
    if (order.trackingNumber) lines.push(`Tracking number: ${order.trackingNumber}`);
    if (order.status === 'awaiting_payment') lines.push('Check PayPal for your payment receipt. The store has not yet verified payment.');
    if (!order.trackingNumber && !order.trackingUrl && !['delivered', 'cancelled'].includes(order.status)) lines.push('No shipment tracking details are available yet.');
    for (const line of lines) {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      trackingResult.append(paragraph);
    }
    if (order.trackingUrl && new URL(order.trackingUrl).protocol === 'https:') {
      const link = document.createElement('a');
      link.href = order.trackingUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Track with carrier ↗';
      trackingResult.append(link);
    }
  } catch (error) {
    trackingResult.replaceChildren();
    trackingMessage.textContent = error.message || 'Tracking is unavailable. Please try again.';
  } finally {
    button.disabled = false;
  }
});
