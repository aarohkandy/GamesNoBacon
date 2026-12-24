// The night-street moment (recording:3). ?street=0 in the address gives the old wheel back.
export const STREET = typeof location === 'undefined' || new URLSearchParams(location.search).get('street') !== '0';
