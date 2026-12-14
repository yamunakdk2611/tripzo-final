export const GATEWAYS = {
  esewa: {
    name: 'eSewa',
    blurb: 'Pay from an eSewa wallet',
    dot: 'bg-[#41A124]',
    testLogin: 'Test eSewa ID 9711111111, password Nepal@123, token 123456.',
  },
  khalti: {
    name: 'Khalti',
    blurb: 'Pay from a Khalti wallet',
    dot: 'bg-[#5C2D91]',
    testLogin: 'Test Khalti ID 9800000001, MPIN 1111, OTP 987654.',
  },
};

/** eSewa ePay takes a signed form POST, so the browser submits one built from the server's fields. */
export function submitEsewaForm(action, fields) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

/** What the gateway appended to the return URL, if this page load is a return from eSewa or Khalti. */
export function gatewayReturn(search) {
  const params = new URLSearchParams(search);
  const pidx = params.get('pidx');
  if (pidx) return { provider: 'khalti', pidx, cancelled: params.get('status') === 'User canceled' };
  // eSewa may append "?data=…" to the failure URL too, so match the prefix.
  if ((params.get('payment') || '').startsWith('esewa-failed')) return { provider: 'esewa', cancelled: true };
  const data = params.get('data');
  if (data) return { provider: 'esewa', data };
  return null;
}
