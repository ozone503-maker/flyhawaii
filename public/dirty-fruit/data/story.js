// Jungle Runnahs: the choose-your-own-adventure part. The DM narrates a story beat and gives you two or three choices.
// What you pick is saved in S.path and changes later scenes. The thief is never named: the reveal is left open.
//
// A scene: text (a string, or a function of the path), and choices. A choice can:
//   set   flags to save in the path          kdu   KDU to add (or take)
//   rider a crew member who rides free this chapter
//   dm    what the DM says after you pick (string or function of the path)
//   act   something the game does: 'fight', 'pay', 'run', 'ask', 'hire'

const LEAD = {
  key: 'Whoever did it had a key to Ipo\'s kitchen.',
  truck: 'A truck with no lights came through around four in the morning.',
  money: 'Whoever sold the stock didn\'t need the money. Cash in hand, no haggling.'
};
const lead = p => LEAD[p.lead] || 'Nobody is saying who did it.';

export const SCENES = {
  'ch-1': {
    title: 'THE BREAK-IN',
    text: 'Ipo\'s kitchen is empty. The aloe, the butters, the ice cream beans, every pound of Fruity Puppy stock, gone overnight. By sunrise the neighbors were already selling it back by the pound. Where do you start?',
    choices: [
      { label: 'Look around Ipo\'s kitchen', set: { lead: 'key' }, dm: 'No broken glass, no busted lock. The door was opened, not forced. Somebody had a key.' },
      { label: 'Ask up and down the street', set: { lead: 'truck' }, dm: 'Erv was up at four. He heard a truck crawl past with no lights on and keep going.' },
      { label: 'Forget clues, go get the fruit', set: { lead: 'money' }, kdu: 25, dm: 'Ipo slips you 25 KDU to start buying it back. "Whoever did this is selling it cheap. They don\'t need the money."' }
    ]
  },
  'ch-2': {
    title: 'BUYING IT BACK',
    text: p => `Your stock is turning up up the ladder. ${lead(p)} Somebody should ride with you for this part. Who comes?`,
    choices: [
      { label: 'Monkey Jockey, he\'s fast', rider: 'monkey', set: { ally: 'monkey' }, dm: 'Monkey Jockey vaults into the bed before you finish asking.' },
      { label: 'ShockBot, he\'s tough', rider: 'shockbot', set: { ally: 'shockbot' }, dm: 'ShockBot folds himself into the passenger seat. "Bodyguard mode."' },
      { label: 'Jeff, he knows everybody', rider: 'jeff', set: { ally: 'jeff' }, dm: 'Jeff brings a box of bottles and a list of who owes him favors.' }
    ]
  },
  'ch-3': {
    title: 'NOBODY TALKS',
    text: p => `Somebody is paying people to keep quiet. ${p.ally ? 'Your ride from up the ladder says the same thing. ' : ''}You need someone on your side who sees things coming. Who do you trust?`,
    choices: [
      { label: 'Dia and her cards', set: { trust: 'dia' }, dm: 'Dia turns one card and goes quiet. "I\'ll tell you when you\'re ready."' },
      { label: 'Tank and his armor', set: { trust: 'tank' }, dm: 'Tank nods once. "Nobody jacks you while my name is on it." The dark trucks will think twice.' },
      { label: 'Nobody. Trust no one.', set: { trust: 'none' }, dm: 'You keep your mouth shut and your eyes open. Every roll gets a little easier when nobody knows your plan.' }
    ]
  },
  'ch-4': {
    title: 'FOLLOW THE FRUIT',
    text: p => `The trail runs out to the far roads. ${p.trust === 'dia' ? 'Dia\'s card keeps coming back to the edge of the map. ' : ''}Which lead do you follow?`,
    choices: [
      { label: 'Out to Mantis on 26', set: { road: 'far' }, dm: 'Mantis has a crate with Ipo\'s handwriting on the lid. He bought it from someone who wore gloves the whole time.' },
      { label: 'The Drone Pilot\'s footage', set: { road: 'drone' }, dm: 'The footage shows the truck clear as day, plates covered, driver\'s face turned away. Somebody knew the drone was up.' },
      { label: 'Sit at Fonk\'s and watch', set: { road: 'watch' }, dm: 'You watch who buys coconut oil all afternoon. One buyer pays with Kudoken that still smells like Ipo\'s kitchen.' }
    ]
  },
  'ch-5': {
    title: 'WHO TOOK IT',
    text: p => {
      const known = [lead(p), p.road === 'far' ? 'They wore gloves.' : p.road === 'drone' ? 'They knew the drone was up.' : p.road === 'watch' ? 'They still spend in Eden Roc.' : ''].filter(Boolean).join(' ');
      return `Down the hill, the last of the stock. Here is what you know: ${known} Somebody down here knows the rest. How do you play it?`;
    },
    choices: [
      { label: 'Set a trap with the last of it', set: { end: 'trap' }, dm: 'You leave a cooler of ice cream beans where everyone can see it, and wait.' },
      { label: 'Let it slip that you know', set: { end: 'bluff' }, dm: 'You tell Dinny you know who did it. By sundown the whole hill has heard. Somebody is sweating.' },
      { label: 'Rebuild and stay ready', set: { end: 'rebuild' }, dm: 'You get Ipo cooking again and put a lock on every door. Whoever it was, they\'ll be back. You\'ll be ready.' }
    ]
  },
  'end': {
    title: 'THE STOCK IS BACK',
    text: p => `Every pound is back in Ipo's kitchen. ${p.end === 'trap' ? 'The cooler is still sitting there. Nobody took the bait yet. ' : p.end === 'bluff' ? 'Somebody on the hill stopped answering their phone. ' : 'Ipo is making jars again. '}The thief is still out there. What now?`,
    choices: [
      { label: 'Keep trading, keep watching', dm: 'Eden Roc goes back to its business. You keep one eye on every dark truck.' },
      { label: 'Throw Ipo a batch party', kdu: -20, dm: 'Twenty KDU of guava and music. Everybody shows up. Somebody at the party smiles a little too much.' }
    ]
  },
  // first time you pull up to a crew member's place
  meet: {
    text: (p, a) => `${a.name} leans on the gate and looks at your truck. ${a.has ? 'You can see Fruity Puppy crates under a tarp behind them.' : 'They\'ve heard about Ipo\'s kitchen.'} What do you do?`,
    choices: [
      { label: 'Ask what they heard', act: 'ask' },
      { label: 'Offer them a ride, first one free', act: 'hire' },
      { label: 'Just trade', dm: 'Business first. Questions later.' }
    ]
  },
  // the dark truck caught you carrying
  jacked: {
    text: p => `The dark truck cuts you off. Three jackers climb out.${p.trust === 'tank' ? ' One of them looks at your truck and says "isn\'t that the one Tank\'s watching?"' : ''} What do you do?`,
    choices: [
      { label: 'Everybody out, fight', act: 'fight' },
      { label: 'Toss them the KDU on you, keep the trunk', act: 'pay' },
      { label: 'Floor it', act: 'run' }
    ]
  }
};

// what people say when you ask about the stolen stock, by the lead you're following
export const RUMORS = {
  key: ['Somebody got a copy of a key made in Hilo last month. That\'s all I know.', 'Ipo hides her spare key in the same place everybody does. Just saying.', 'Whoever did it walked right in. No noise.'],
  truck: ['I heard the truck. No lights, engine off down the hill, coasted.', 'Same dark truck came by twice that week. Never stopped.', 'Four in the morning, tires on gravel, then nothing.'],
  money: ['They sold it to me for half. Didn\'t even count the KDU.', 'Whoever it was had a roll of KDU thicker than mine.', 'They weren\'t selling for money. They were selling to get rid of it.'],
  any: ['Don\'t ask me. I just bought it.', 'They said keep quiet. So I\'m keeping quiet.', 'Ask Dia. She knows things.', 'You\'re not the only one looking. Be careful.', 'Whoever it was knows Ipo. That\'s what bugs me.']
};
