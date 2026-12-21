const FEATURES = {
  showCollection: false,
  // KNET is not connected. Until PAYMENTS_LIVE=true every payment step and
  // invoice states plainly that no money has been taken.
  paymentsLive: process.env.PAYMENTS_LIVE === 'true'
};
// A booking recorded without a real payment keeps saying so on its own invoice,
// even after payments go live: that statement stays true for that booking.
const moneyTaken = subscription => FEATURES.paymentsLive && subscription.payment_status !== 'paid_simulated';
module.exports = { FEATURES, moneyTaken };
