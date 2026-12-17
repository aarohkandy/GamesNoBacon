// The caller and exact words are shared by the on-device recordings and
// instrument captions, including faint signals behind the main carrier.
export const landingSignals = [
  { id: 'baths', bearing: -38, name: 'Salt Baths', source: 'Hospital porter',
    plea: 'The lift’s stuck between floors. I’ve got twelve beds up here. Can you get underneath us?' },
  { id: 'bridge', bearing: 0, name: 'The Thread', source: 'Bridge warden',
    plea: 'Two boats tore loose. There’s a hole in the bridge and people are jumping.' },
  { id: 'nine', bearing: 38, name: 'Dock Nine', source: 'Aboard the Mercy',
    plea: 'The Mercy’s chained to the quay. There are a hundred and six of us down here.' },
];

export const broadcastLines = [
  {
    id:'red', key:'CITY', name:'City broadcast', color:0xb22218, light:0xff3c1c, frequency:560,
    monitor:['Night clerk', 'Every kitchen in Bellweather is on this line. Give me a name, Miss Venn.'],
    clear:['Night clerk', 'I kept the inquest disc. I always wondered why they only put one name on it.'],
  },
  {
    id:'green', key:'CALLS', name:'Incoming calls', color:0x126d4a, light:0x40ffaa, frequency:640,
    monitor:['Sil', 'Mara, can you hear me? Two people on the jetty. I’ve got room for one.'],
    clear:['Nurse', 'There’s a whole ward up there. If I can just get to them before the stairs go.'],
  },
  {
    id:'black', key:'GATES', name:'Gate crews', color:0x151b1c, light:0xffdb8b, frequency:720,
    monitor:['Gatekeeper', 'I can feel the sea on the other side of this wheel. Who’s giving the orders tonight?'],
    clear:['Gatekeeper', 'I know that voice. Last time it was your mother on the line. I was here then, too.'],
  },
];
