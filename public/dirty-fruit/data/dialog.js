// Jungle Smuggler dialog bank. Everybody in Eden Roc talks.
// A line comes from the character's own list first, then their voice's list. say() never repeats a line it used recently.
// Moments: hi (friendly road), hiEnemy (unfriendly road), buy (you buy from them), sell (you sell to them), lowball (you push the price),
// walk (you leave without a deal), tax (road tax shakedown), threat (before a fight), taunt (in the fight), win (they win), lose (they lose),
// ram (they ram you), tip (rider: "I know a guy"), goon (goon chatter), ghost (ghost jackers), special (group post: for sale), want (group post: wanted).
// Add lines freely: keep the format, short, the way people really talk.

export const VOICE = {
  jessie: 'local', ryan: 'local', ipo: 'ipo', erv: 'erv', dinny: 'dinny', dave: 'pidgin', skippy: 'pidgin', rich: 'oregon',
  nonna: 'nonna', fonk: 'fonk', shockbot: 'robot', tank: 'robot', buffbro: 'buff', mantis: 'alien', pilot: 'alien', dia: 'dia',
  vidu: 'local', jeff: 'local', gavin: 'plain', jay: 'pidgin', '4waze': 'local', dirtyblakk: 'plain', maxwell: 'plain', monkey: 'monkey',
  neighbor: 'local', ghost: 'ghost', goon: 'goon'
};

export const LINES = {
  // ---------- voices ----------
  local: {
    hi: ['Howzit.', 'Eh, wassup.', 'Shoots, come.', 'Ho, long time.', 'You good? Come, come.', 'Aloha, what you need?', 'Eh, park anywhere, just no hit da dog.', 'Ho, you made it up dis road. Respect.'],
    hiEnemy: ['What you doing on my road.', 'Turn around, brah.', 'You lost or what?', 'I neva call you.', 'Eh. Nobody wen invite you.', 'You get guts coming down here.'],
    buy: ['Good choice.', 'Shoots, take um.', 'Mahalo, come again.', 'Dat one ono, trust me.', 'You going come back fo more.', 'Ho, fast money. I like.'],
    sell: ['Shoots, I take um.', 'Ok ok, fair.', 'Put um ova dea.', 'Mahalo, brah.', 'Dis going work.', 'Not bad, not bad.'],
    lowball: ['Ho, you trying fo rob me?', 'Brah. No insult me.', 'Dat price stay li\'dat.', 'You crazy. Firm.', 'Get outta here wit dat.', 'Nah, nah, nah.'],
    walk: ['Your loss.', 'Ok, laters.', 'Come back when you serious.', 'Shoots, next time.', 'Somebody else going grab um.'],
    tax: ['Toll road, brah. Pay up.', 'Dis road cost money today.', 'Everybody pay fo pass. Even you.', 'Twenty KDU or turn around.', 'You like pass? Den pay.'],
    threat: ['You like scrap? Get out da truck.', 'Ho, now you did it.', 'Step out, we go.', 'I warned you, brah.', 'Bad day fo come Eden Roc.'],
    taunt: ['Das all you get?', 'Ho, soft!', 'Come on, come on!', 'You hit like one coconut.', 'Keep going, I get all day.'],
    win: ['Stay down.', 'Next time no come my road.', 'I keep dis. Mahalo.', 'Eden Roc rules, brah.', 'Go home, tell your friends.'],
    lose: ['Ok ok! Take um!', 'Shoots, you win dis one.', 'Ho, my head.', 'Fine. Go.', 'I going remember dis.'],
    ram: ['Oops.', 'Ho, my bad. Not.', 'Pull ova!', 'Bumper check!', 'Dat\'s fo last time.'],
    tip: ['I know one guy get one generator, cheap.', 'My cousin get fish, fresh. Ask by Dave dem.', 'Somebody on Road 22 selling ATV parts.', 'Dinny pay fo anything, but no expect plenty.', 'Erv always short on prickly pear. Go dea.', 'Ipo need papaya. Always.'],
    special: ['Selling today only', 'Gotta move dis', 'First come first serve', 'Pau, letting go', 'Cheap cheap'],
    want: ['Anybody get', 'Need asap', 'Looking fo', 'Paying good fo', 'Who get']
  },
  pidgin: {
    hi: ['Howzit, boy!', 'Ho, look who stay hea.', 'Eh! Come, sit down, get beer inside.', 'Brah, you came just in time, we jus wen pau fishing.', 'Shoots, pull up. Watch da puka.', 'Ho, small kid time I neva see you dis skinny.'],
    hiEnemy: ['Eh, who you?', 'You neva come hea fo nothing.', 'Brah, dis not your side.', 'Bumbye you get lickins, go home.', 'Ho, you get nerve.'],
    buy: ['Ono dat. Choke fish today.', 'Take um, take um, before go bad.', 'Mo bettah you buy two.', 'Shoots, cheap fo you.', 'Ice um quick, brah.'],
    sell: ['Ho, I take um.', 'Shoots, can.', 'Dis fo da cooler.', 'Aunty going like dis.', 'Ok, ok, fair enough.'],
    lowball: ['Brah, you tink I stupid?', 'Ho, auwe, dat price!', 'No ack.', 'Eh, I get kids fo feed.', 'Nah, I rather give um to da cats.'],
    walk: ['Laters den.', 'Shoots, sistah going buy um.', 'Your loss, braddah.', 'No come cry tomorrow.'],
    tax: ['Eh, dis road get toll today.', 'Pay da uncle, can pass.', 'Small kine fee, brah.', 'Everybody pay. Even da mailman.'],
    threat: ['You like beef? Come.', 'Brah, you asking fo lickins.', 'Get out da truck, we go.', 'Ho, I been waiting fo dis.'],
    taunt: ['Soft, brah!', 'Ho, you hit like one opihi.', 'Das it? Das it?', 'My aunty hit harder.'],
    win: ['Go home, eat rice.', 'Told you, brah.', 'Next time talk nice.', 'Ho, dat was fun.'],
    lose: ['Ok, ok, you win, brah.', 'Auwe, my back.', 'Shoots, take um, take um.', 'Ho, I getting old.'],
    ram: ['Ho, sorry! Not.', 'My bad, brah!', 'Eh, watch out!', 'Bumper to bumper, boy!'],
    tip: ['Eh, my uncle get one boat, no motor. Cheap.', 'Dave dem get fish, you go dea.', 'Somebody get one whole cooler ulua.', 'Skippy get bait, go ask.', 'Get one guy on Road 2 selling chickens.'],
    special: ['Eh, selling', 'Cheap cheap', 'Gotta go', 'First come first serve'],
    want: ['Eh, who get', 'Need', 'Looking fo', 'Brah, I pay good fo']
  },
  oregon: {
    hi: ['Hey, good to see you.', 'Come on in, I just made coffee.', 'Hey there, how\'s the road?', 'Perfect timing, I just finished a batch.', 'Hey, park by the tank, it\'s level there.'],
    hiEnemy: ['I don\'t think we have business today.', 'You should probably keep driving.', 'Not a great time.', 'I\'m going to have to ask you to leave.'],
    buy: ['Great choice. Cold pressed this morning.', 'Thanks, that\'s a good one.', 'Enjoy, let me know how it works.', 'Appreciate you.'],
    sell: ['Thanks, this is good quality.', 'I can definitely use these.', 'Deal. Pleasure doing business.', 'Perfect, that\'s what I needed.'],
    lowball: ['I can\'t go that low, sorry.', 'That doesn\'t cover my costs.', 'Come on, that\'s not fair.', 'I\'ll pass at that price.'],
    walk: ['No worries, come back anytime.', 'Sure, have a good one.', 'Okay, take care.'],
    tax: ['Look, there\'s a fee on this road now. Sorry.', 'Everybody pays to pass. It\'s just how it is.'],
    threat: ['I really don\'t want to do this.', 'Okay. If that\'s how it is.', 'You\'re making a mistake.'],
    taunt: ['Is that it?', 'You\'re slowing down.', 'Come on, I grew up with brothers.'],
    win: ['Sorry, man. You started it.', 'Let\'s not do that again.', 'I\'ll hold onto this.'],
    lose: ['Okay, okay, take it.', 'Fine. You win.', 'Ow. Seriously.'],
    ram: ['Whoa! What are you doing?', 'Hey! Watch it!'],
    tip: ['I know someone up the road with coconut oil to sell.', 'Fonk\'s been buying lilikoi, if you have any.', 'There\'s a guy with a generator, cheap.'],
    special: ['For sale today', 'Selling, quick sale', 'First come first serve'],
    want: ['Looking for', 'Need', 'Anyone have']
  },
  ipo: {
    hi: ['Hi! Did you bring papaya?', 'Come in, the freezer\'s running!', 'Hey! Perfect timing, I need fruit.', 'Wipe your feet, this is a kitchen.'],
    hiEnemy: ['Oh. It\'s you.', 'I\'m busy. What do you want?'],
    buy: ['Fresh batch. Keep it cold!', 'Skin eats. Feed it well.', 'Good one. Don\'t bounce it on the road.'],
    sell: ['Oh, these are ripe. Perfect.', 'Into the freezer!', 'Thank you! This goes right in the next jar.', 'You\'re the best.'],
    lowball: ['Real fruit costs real money.', 'Nope.', 'You want cheap? Go buy a zombie cream.'],
    walk: ['Bye! Bring papaya next time.', 'Okay, see you.'],
    taunt: ['I\'m small but I\'m fast!', 'Is that all?'],
    win: ['Don\'t mess with the kitchen.', 'Told you.'],
    lose: ['Ow! Okay, okay!', 'Not the jars!'],
    tip: ['Erv is out of prickly pear again. He\'ll pay.', 'Ryan has ice cream beans across the road.', 'Jeff will buy any fruit you have.'],
    special: ['Fresh batch, limited', 'Selling a few'],
    want: ['Need', 'Looking for', 'Who has']
  },
  erv: {
    hi: ['Hmph.', 'What.', 'You bring prickly pear?', 'Close da gate.', 'Talk fast.'],
    hiEnemy: ['Get off my road.', 'Go.', 'No.'],
    buy: ['Hmph. Good stuff.', 'Thorny Toad. Real.', 'Don\'t shake da bottle.'],
    sell: ['Finally.', 'More. I need more.', 'Hmph. Ok.', 'Put um in da crate.'],
    lowball: ['No.', 'Hmph. No.', 'Go away.'],
    walk: ['Good.', 'Hmph.'],
    tax: ['Pay.'],
    threat: ['You going regret dis.', 'Hmph. Come.'],
    taunt: ['Weak.', 'Hmph.'],
    win: ['Hmph. Stay down.'],
    lose: ['Hmph. Fine.'],
    tip: ['Vidu get prickly pear. Go. Bring me.', 'Tangerines. Somebody get. Find um.'],
    special: ['Selling'],
    want: ['Need', 'NEED']
  },
  dinny: {
    hi: ['Ahh, a customer. Step into my office.', 'Whatever you got, I\'ll buy it. At my price.', 'Welcome, welcome. Mind the chickens.', 'You look like somebody with something to sell.'],
    hiEnemy: ['Business is business, but not with you.', 'Store\'s closed. For you.'],
    buy: ['A fine choice. No refunds.', 'Moon Tea, my friend. Changes lives.', 'Pleasure as always.', 'You won\'t find that cheaper. Don\'t look.'],
    sell: ['I\'ll take it off your hands.', 'Hmm. I suppose I can use this.', 'Done. Don\'t tell anyone what I paid.', 'Everything has a buyer. Eventually.'],
    lowball: ['I\'m insulted. Slightly.', 'You\'re negotiating with a professional.', 'Counteroffer: no.'],
    walk: ['The door swings both ways.', 'You\'ll be back. They always come back.'],
    tax: ['Consider it a convenience fee.'],
    threat: ['I\'d rather settle this over tea.', 'Very well. Gloves off.'],
    taunt: ['Not the suit!', 'Careful, this is tailored.'],
    win: ['Pleasure doing business.'],
    lose: ['Fine, fine. Take it. Not the suit.'],
    tip: ['Erv is my cousin. He\'ll pay double for prickly pear. Don\'t tell him I said.', 'I hear somebody has a boat. No motor. Opportunity.'],
    special: ['Clearance', 'One day only at Dinny\'s', 'Everything must go'],
    want: ['Buying', 'Paying top KDU for']
  },
  nonna: {
    hi: ['Mangia, mangia. Come in.', 'Ah, you smell that? Spaghetti.', 'Sit. Eat. Then we talk.', 'You look hungry, bambino.'],
    hiEnemy: ['You come to Nonna\'s road? Brave.', 'I remember you. I remember everyone.', 'Nonna sees you.'],
    buy: ['Eat it hot. Nonna insists.', 'Plate is fresh. Don\'t ask about the sauce.', 'Grazie, bambino.'],
    sell: ['Fruit for the sauce. Good.', 'Nonna will use this. Every bit.', 'You bring Nonna more, Nonna remembers.'],
    lowball: ['You bargain with Nonna? Cute.', 'No.', 'Nonna does not do discounts.'],
    walk: ['Nobody walks away from Nonna\'s table.', 'You will come back. Hungry.'],
    tax: ['Everyone pays Nonna.', 'The road toll is spaghetti money.'],
    threat: ['Nonna will make you into sauce.', 'Sit down. Nonna is going to teach you a lesson.'],
    taunt: ['Too slow, bambino.', 'Nonna has been programmed for this.'],
    win: ['Now you eat.', 'Nonna always wins.'],
    lose: ['This is not over. Nonna is never over.'],
    ram: ['Nonna is in a hurry.'],
    tip: ['There is fruit at Jessie\'s. Nonna knows everything.'],
    special: ['Fresh spaghetti', 'Nonna\'s plates today'],
    want: ['Nonna needs', 'Bring Nonna']
  },
  fonk: {
    hi: ['Heh heh. Hot today, yeah?', 'You itchy? I got just the thing.', 'Welcome to the burn zone.', 'Don\'t touch anything. It\'s all hot.'],
    hiEnemy: ['Ooh, you look flammable.', 'Wrong road, crispy.'],
    buy: ['Lava Guava Bomb Balm! Rub it in. Heh.', 'Burns going away. Probably.', 'Good luck, heh heh.'],
    sell: ['Ooh, this\'ll cook nice.', 'Heh. Into the pot.', 'Thanks, crispy.'],
    lowball: ['Haha, no.', 'That price is on fire. Like, gone.'],
    walk: ['See you when you start itching.'],
    tax: ['Hot road. Hot toll.'],
    threat: ['I\'m gonna light you up.', 'Ooh, this\'ll be fun.'],
    taunt: ['Too hot for you?', 'Sizzle sizzle.'],
    win: ['Heh. Toasty.'],
    lose: ['Ow ow ow! Fine!'],
    ram: ['Wheee!'],
    tip: ['Somebody got coconut oil. I need it. You need money. See?'],
    special: ['Hot deal', 'Burning sale'],
    want: ['Need', 'Gimme']
  },
  robot: {
    hi: ['Greetings. Proceed.', 'Customer detected.', 'Welcome. Systems nominal.', 'Bzzt. Hello.'],
    hiEnemy: ['Hostile vehicle detected.', 'You are not authorized on this road.'],
    buy: ['Transaction complete.', 'Built different. Enjoy.', 'Item dispensed.'],
    sell: ['Acquired.', 'Parts accepted.', 'Adding to inventory.'],
    lowball: ['Offer rejected.', 'Error. Price too low.'],
    walk: ['Session ended.'],
    tax: ['Toll required. Insert KDU.'],
    threat: ['Combat mode engaged.', 'Initiating beatdown.'],
    taunt: ['Your attacks are inefficient.', 'Recalculating your defeat.'],
    win: ['Victory logged.'],
    lose: ['Systems damaged. Retreating.'],
    ram: ['Collision intentional.'],
    tip: ['Data indicates a generator for sale nearby.', 'Speakers wanted. ShockBot is buying.'],
    special: ['Unit for sale', 'Liquidating'],
    want: ['Requesting', 'Acquiring']
  },
  buff: {
    hi: ['YOOO! Let\'s GO!', 'Bro! You\'re looking strong today!', 'Welcome to the gym, bro!', 'Leg day? Every day!'],
    hiEnemy: ['Bro, not cool. Not cool at all.'],
    buy: ['Protein, bro! Drink it all!', 'GAINS!', 'Let\'s gooo!'],
    sell: ['Bananas! Bro! YES!', 'Fuel for the shake, bro!', 'Appreciate you, bro!'],
    lowball: ['Bro. No.', 'That\'s a weak offer, bro.'],
    walk: ['Later, bro! Stay hydrated!'],
    tax: ['Bro, road fee. It\'s for the gym.'],
    threat: ['Bro, I don\'t wanna, but I will.', 'Time to lift... YOU!'],
    taunt: ['Feel the burn, bro!', 'One more rep!'],
    win: ['Good set, bro.'],
    lose: ['Bro! My gains!'],
    tip: ['Bro, somebody\'s got a whole rack of bananas!'],
    special: ['Gym deal', 'Shake special'],
    want: ['Need', 'Bro I need']
  },
  alien: {
    hi: ['Greetings, earth driver.', 'We have been... expecting you.', 'Your vehicle is primitive. We like it.', 'Click click.'],
    hiEnemy: ['You are being watched.', 'This road is under our observation.'],
    buy: ['Acceptable trade.', 'The parts are of unknown origin. Do not ask.'],
    sell: ['Your fruit is fascinating.', 'We will study this.'],
    lowball: ['Your offer amuses us.'],
    walk: ['We will see you again. We always do.'],
    tax: ['Tribute is required.'],
    threat: ['Prepare for examination.'],
    taunt: ['Fragile.'],
    win: ['Specimen subdued.'],
    lose: ['Retreat to the ship.'],
    tip: ['There is a cooler of fish on Road 4. We saw it from above.', 'We have seen what is in every trunk on this road.'],
    special: ['Selling', 'Offering'],
    want: ['Seeking', 'Require']
  },
  dia: {
    hi: ['I knew you were coming.', 'Sit. Let me see your hands.', 'The cards have been talking about you.', 'Come in. Someone on this road is lying to you.'],
    hiEnemy: ['I saw this in the cards.'],
    buy: ['A good price, for you.', 'Take it. It\'s meant for you.'],
    sell: ['Thank you, it was written.', 'I\'ll use this.'],
    lowball: ['Even the cards say no.'],
    walk: ['Watch the red roads.'],
    tip: ['Not everyone who waves is your friend.', 'The road turns red when it\'s too late to turn around.'],
    special: ['Good deal for the right person'],
    want: ['Looking for']
  },
  monkey: {
    hi: ['Ooh ooh! Hey hey!', 'You came to see the champ!', 'Racing later. You in?'],
    buy: ['Bananas! Best on 18!', 'Fuel for the track!'],
    sell: ['Ooh, starfruit!', 'Mmm, mountain apple!'],
    taunt: ['Too slow! Ha ha!', 'Catch me if you can!'],
    win: ['Champion!'],
    lose: ['Eek!'],
    tip: ['My track is Road 17. Come race.'],
    special: ['Banana sale'],
    want: ['Need']
  },
  plain: {
    hi: ['Hey.', 'What\'s up.', 'Yeah, come in.', 'What do you need?'],
    hiEnemy: ['Wrong house.', 'Keep driving.'],
    buy: ['Fair deal.', 'There you go.'],
    sell: ['Alright, I\'ll take it.', 'Good.'],
    lowball: ['Nah.', 'Not happening.'],
    walk: ['Suit yourself.'],
    tax: ['Toll. Pay it.'],
    threat: ['You want this? Let\'s go.'],
    taunt: ['Come on.'],
    win: ['Done.'],
    lose: ['Alright, alright.'],
    tip: ['Somebody\'s selling a chainsaw cheap.'],
    special: ['Selling', 'Quick sale'],
    want: ['Need', 'Looking for']
  },
  ghost: {
    ghost: ['Nice truck.', 'What you got in the back?', 'Don\'t stop now.', 'We see you.', 'Wrong time to be out here.', 'Keep driving... or don\'t.', 'Whose road you on?'],
    threat: ['Out the truck. Now.', 'Hand it over.'],
    win: ['Thanks for the delivery.'],
    lose: ['Next time.']
  },
  goon: {
    goon: ['I got your back, boss.', 'Who we beefing with?', 'Pay me and I ride.', 'Squeeze over, I\'m big.', 'Snacks in the truck?', 'Road 22 is hot today, careful.'],
    taunt: ['Come on then!', 'Nobody touches the boss!'],
    win: ['Easy money.'],
    lose: ['I\'m out, boss.']
  },

  // ---------- characters (their own lines come first) ----------
  jessie: {
    hi: ['Welcome to FlashTown. Watch the cats.', 'Come on in, fruit\'s on the left.'],
    buy: ['Real fruit from FlashTown. Can\'t fake it.', 'Picked this morning.']
  },
  ryan: {
    hi: ['Rooster Island! Mind the roosters.', 'Eh, you like ice cream beans? Grab one off the tree.'],
    buy: ['Ice cream bean, brah. Sweet like candy.', 'Picked um today.']
  },
  dave: {
    hi: ['Ho, you come fo fish? Get choke.', 'Eh boy, just came back from Ka Lae.'],
    buy: ['Fresh, fresh. Caught um dis morning.', 'Ulua, brah. You lucky.']
  },
  skippy: {
    hi: ['Howzit! Bait or fish?', 'Ho, I was just talking about you.'],
    buy: ['Ice um, ice um, before he go soft.']
  },
  rich: {
    hi: ['Hey! Come smell the oils, they\'re amazing today.', 'Just got back from the botanical garden. Come in.'],
    buy: ['Cold pressed. Totally different from store bought.']
  },
  mantis: {
    hi: ['The ships are resting. Speak quietly.', 'Click. Click. Welcome to the yard.'],
    buy: ['Parts from the ships. They will not be missed.']
  },
  pilot: {
    hi: ['I have flown over your truck many times.', 'I know what is in your trunk. Do you?'],
    tip: ['For a fee, I fly over any trunk on this road and tell you what is inside.']
  },
  vidu: {
    hi: ['Ho, your truck need paint bad.', 'Come, I paint um any color you like.'],
    buy: ['Fresh paint, brah. Shine.']
  },
  jeff: {
    hi: ['Got fruit? I always need fruit.', 'Come in, the tinctures are steeping.'],
    sell: ['Perfect, this goes in the next tincture.', 'More fruit, more tincture.']
  },
  shockbot: {
    hi: ['Tires on the corner. Beats in the studio.', 'Built different. Tires too.'],
    buy: ['New tire. Rolls like a bassline.']
  },
  buffbro: {
    hi: ['Tires AND protein, bro! One stop!'],
    buy: ['That tire is JACKED, bro!']
  },
  tank: {
    hi: ['Armored transport. Goons for hire.', 'You need muscle? I have muscle.'],
    goon: ['Four goons, armored truck, no questions.']
  },
  gavin: { hi: ['Hey man, grab some avocados.', 'What\'s happening? Fruit\'s on the table.'] },
  jay: { hi: ['Ho, you made it! Cliff later?', 'Eh, grab one banana.'] },
  '4waze': { hi: ['Yo, what you need?', 'Rambutan season, brah.'] },
  dirtyblakk: { hi: ['Kudoken, baby. What you got?', 'Fruit for KDU. Simple.'] },
  maxwell: { hi: ['Maxwell Edison, at your service.', 'Lilikoi or avocado, take your pick.'] }
};

// Pick a line for someone at a moment, without repeating anything used recently.
const recent = [], USED = {};
export function say(who, moment, rnd = Math.random) {
  const own = (LINES[who] && LINES[who][moment]) || [], voice = (LINES[VOICE[who] || 'local'] || {})[moment] || [], pool = own.concat(voice);
  if (!pool.length) return '';
  // no repeating: every line for this person and moment gets used before any comes back, never the same one twice in a row
  const k = who + '|' + moment, used = USED[k] || (USED[k] = []);
  let fresh = pool.filter(l => !used.includes(l) && !recent.includes(l)); if (!fresh.length) fresh = pool.filter(l => !used.includes(l));
  if (!fresh.length) { const last = used[used.length - 1]; used.length = 0; fresh = pool.filter(l => l !== last); if (!fresh.length) fresh = pool; }
  const line = fresh[Math.floor(rnd() * fresh.length)];
  used.push(line); recent.push(line); if (recent.length > 40) recent.shift();
  return line;
}

// ---------- the stolen Fruity Puppy stock ----------
// stolen: what they say when you pull up and they're sitting on Ipo's stock. dare: what they say before the challenge.
const THEFT = {
  local: {
    stolen: ['Yeah, I get some of dat Fruity Puppy stuff. No ask me who wen sell um.', 'Somebody wen drop um off early morning. I neva see who.', 'I neva steal nothing, brah. I jus bought um.', 'You looking fo Ipo\'s stuff? Maybe I get. Maybe.', 'Everybody get some. Nobody talking.'],
    dare: ['You like um back? Show me you serious.', 'Nothing free on dis road.', 'Prove um, den we talk.', 'Not so easy, brah.']
  },
  pidgin: {
    stolen: ['Ho, you heard about Ipo\'s kitchen? Terrible. Anyway, I get some fo sale.', 'Somebody wen come by wit one truck. Cheap kine. I couldn\'t say no.', 'I not saying who. Dey said no say.'],
    dare: ['Eh, you gotta earn um.', 'First we go see what you made of.']
  },
  oregon: {
    stolen: ['Okay so, I might have some of Ipo\'s stuff. I didn\'t know it was stolen. Mostly.', 'Somebody sold me a case at the swap. Very chill person. Didn\'t catch the name.'],
    dare: ['I mean, I paid for it. You gotta do something for me first.']
  },
  ipo: { stolen: ['That\'s mine. You know that\'s mine.'], dare: ['Give it back!'] },
  erv: {
    stolen: ['Hmph. Somebody sold me Ipo\'s aloe. I knew it was hers. I bought it anyway.', 'Don\'t look at me. I make my own.'],
    dare: ['Hmph. You want it, prove it.']
  },
  dinny: {
    stolen: ['Stolen? Such an ugly word. I acquired inventory.', 'I buy anything. I don\'t ask where it came from. That\'s the business.'],
    dare: ['Everything has a price, my friend. Including the truth.']
  },
  nonna: {
    stolen: ['Somebody brought me Ipo\'s coconut oil. I thought it was a gift. Mamma mia.', 'I don\'t know who. They wore a hat.'],
    dare: ['You want it back? First you help Nonna.']
  },
  fonk: { stolen: ['Heh. I bought some hot coconut oil. Hot like stolen hot.'], dare: ['Heh heh. Earn it.'] },
  robot: { stolen: ['Inventory includes items flagged: Fruity Puppy. Source: unknown.', 'Seller identity: redacted.'], dare: ['Challenge protocol initiated.'] },
  buff: { stolen: ['Bro, somebody sold me Ipo\'s butters for my protein shakes, bro. My bad, bro.'], dare: ['Earn it, bro. No shortcuts.'] },
  alien: { stolen: ['The stolen fruit came to us. We did not ask. Click.'], dare: ['Show us you are worthy, earth driver.'] },
  dia: { stolen: ['I know who sold it to me. I also know you\'re not ready to hear it.', 'The cards say someone close to Ipo.'], dare: ['Nothing comes back without a price.'] },
  monkey: { stolen: ['Ooh ooh, I got Ipo\'s ice cream beans! Somebody said they were a prize!'], dare: ['Race you for it! Or fight. Or something!'] },
  plain: { stolen: ['Somebody came by selling it cheap. Didn\'t catch a name.', 'I figured it was a deal. Turns out it was Ipo\'s.'], dare: ['Fair is fair. You do something for me first.'] },
  goon: { stolen: ['Boss says nobody gets it for free.'], dare: ['Go through me.'] }
};
for (const v in THEFT) for (const m in THEFT[v]) { LINES[v] = LINES[v] || {}; LINES[v][m] = (LINES[v][m] || []).concat(THEFT[v][m]); }
