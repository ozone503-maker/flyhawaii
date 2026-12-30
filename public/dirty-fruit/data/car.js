// Jungle Runnahs: talk in the truck. Whoever is riding with you talks, to you and to each other.
// Moments: ride (just hired), idle (driving around), pothole (big hit), dogs (dogs in the road), deal (you just made a deal),
// win (your crew won a fight), lose (your crew lost), chase (someone's on you), jacker (jackers near), rain, fast (flooring it), pay (wages).
// BANTER is two or three line exchanges between two riders. DM is the game brain calling the scene like a dungeon master.
// Add lines freely: short, in their own voice, the way they really talk.

export const CAR = {
  jessie: {
    idle: ['Watch for the big hole by the mailbox that isn\'t there.', 'Twenty five cats at home waiting on us.', 'If we see lilikoi on the side, we stop.', 'Rooster Island has the ice cream beans this week.', 'This road was smooth once. Allegedly.'],
    pothole: ['Ho! That one had a family in it.', 'Hang on to something.', 'Felt that in my teeth.'],
    dogs: ['Dogs! Hold on!', 'Every road has its own pack.'],
    win: ['That\'s my crew.', 'Everybody okay? Good. Back in.'],
    lose: ['We\'ll get it back.', 'Stash first next time. Lesson learned.']
  },
  ipo: {
    ride: ['Scoot over, I\'m bringing my cooler.', 'Okay but we\'re stopping for papaya.', 'I\'ve got a batch going, so let\'s be quick.'],
    idle: ['Did you know lilikoi seeds are full of good oils? For skin, I mean.', 'If anybody asks, I was never in this truck.', 'Ice cream bean pulp tastes like cotton candy. Ryan won\'t share.', 'I can smell the guava from here. Pull over. Kidding. Unless?', 'Fresh is the whole point. Nothing sits in a warehouse.', 'This truck needs a fruit holder. Like a cup holder, for fruit.', 'Erv keeps saying fresh is a gimmick. Erv is wrong.', 'Every jar starts with something we picked that morning.'],
    pothole: ['My cooler!', 'Ow. Okay. Ow.', 'Was that a road or a cave?', 'Everything\'s fine, the cooler\'s fine, I\'m fine.'],
    dogs: ['Aww, puppies! Don\'t hit them!', 'That\'s the same brown one from yesterday.', 'Slow down, they have places to be.'],
    deal: ['Nice. That covers a whole batch.', 'You\'re getting good at this.', 'I would have asked for two more.'],
    win: ['I\'m small but I bite!', 'Did you see that? I did that!', 'Okay, my paws hurt now.'],
    lose: ['Next time we bring Tank.', 'I want my KDU back.', 'That was not cute.'],
    chase: ['They\'re right behind us!', 'Go go go!', 'Take the back road!'],
    jacker: ['Dark truck. Dark truck!', 'Don\'t make eye contact.'],
    rain: ['Rain is good for the fruit. Less good for the road.', 'Windows up, my fur frizzes.'],
    fast: ['Faster is fun, faster is fun!', 'Wheee!'],
    pay: ['Payday! Thank you, boss.']
  },
  erv: {
    ride: ['Hmph. Fine.', 'Drive. Don\'t talk.', 'I sit in the back. Don\'t ask why.'],
    idle: ['Prickly pear grows anywhere. Like me.', 'Thorny Toad doesn\'t need a fancy jar.', 'Ipo puts flowers on everything.', 'Hmph.', 'This road. Every day. This road.', 'You call that a shortcut?', 'I need ingredients. Not scenery.', 'Wake me when we sell something.'],
    pothole: ['Hmph!', 'Again?', 'You aim for those.'],
    dogs: ['Dogs. Always dogs.', 'Just drive.'],
    deal: ['Fine.', 'Could be better.', 'Hmph. Okay.'],
    win: ['Weak.', 'Toad stays standing.', 'Next.'],
    lose: ['Hmph. Lucky.', 'I wasn\'t trying.'],
    chase: ['Lose them.', 'Left. Go left.'],
    jacker: ['Jackers. Don\'t stop.'],
    rain: ['Good. Toads like rain.'],
    fast: ['Finally.'],
    pay: ['About time.']
  },
  ryan: {
    ride: ['Rooster Island in the house.', 'I\'ll ride, but we swing by my place after.', 'Brought ice cream beans for the road.'],
    idle: ['You know these beans come off a tree, right? People never believe me.', 'Rooster woke me up at three again.', 'Fruity Puppy started at a kitchen table, you know that?', 'Look at that guava tree just going for it.', 'We should plant ice cream beans down this whole road.', 'I could live in this truck. Not this truck. A better truck.', 'Every time we drive Punahele I want to plant something.'],
    pothole: ['Oof. Felt that one.', 'There goes my back.', 'Road tax, brah.'],
    dogs: ['Dogs out early.', 'Those dogs run this street.'],
    deal: ['Good one.', 'That\'s how we eat.', 'Rooster Island approves.'],
    win: ['Don\'t mess with farmers.', 'Shoots, that felt good.'],
    lose: ['Ho. My pride.', 'We go again later.'],
    chase: ['They tailing us!', 'Floor it!'],
    jacker: ['Jackers on the left!'],
    rain: ['Trees love this.'],
    fast: ['Yeah buddy!'],
    pay: ['Mahalo, boss.']
  },
  monkey: {
    ride: ['Ooh ooh! Shotgun!', 'The champ is riding with you!', 'Let me drive. Please. Please.'],
    idle: ['Race me to the end of the road. Oh wait, same truck.', 'I could beat this truck on foot. Probably.', 'My track is on 17. Best track on the island.', 'Kudoken Meadows is calling me.', 'Faster! I mean, if you want.', 'Did you know I\'ve never lost? Don\'t check.'],
    pothole: ['Wheee!', 'Do it again!', 'That was a jump!'],
    dogs: ['Race the dogs!', 'Ooh ooh, doggies!'],
    deal: ['Ka-ching!', 'Champ money!'],
    win: ['Champion!', 'Ha ha! Too slow!'],
    lose: ['Rematch! Rematch!', 'I slipped.'],
    chase: ['Race! Finally a race!', 'They can\'t catch us!'],
    jacker: ['Ghost trucks! Spooky!'],
    rain: ['Slip and slide!'],
    fast: ['YES! YES! YES!', 'This is my speed!'],
    pay: ['Banana money!']
  },
  jeff: {
    ride: ['Got room for a box of bottles?', 'I\'ll ride if we hit a fruit stand.'],
    idle: ['Tinctures take weeks. People think it\'s magic. It\'s waiting.', 'I always need fruit. Always.', 'Some of these roadside plants, you don\'t want to know.', 'Smell that? That\'s noni. Don\'t eat it.', 'Labels by hand. Every one.'],
    pothole: ['My bottles!', 'Careful, glass in the back.'],
    dogs: ['Easy, easy.'],
    deal: ['That\'ll keep the jars full.', 'Good trade.'],
    win: ['Didn\'t even spill.'],
    lose: ['They took my samples.'],
    chase: ['Keep it smooth, please.'],
    pay: ['Thanks.']
  },
  shockbot: {
    ride: ['Passenger mode engaged.', 'Bzzt. Riding.'],
    idle: ['Tire tread analysis: you need tires.', 'I sell tires on 16. Tell your friends.', 'Calculating optimal pothole avoidance. Result: impossible.', 'New beat in my head. It goes boom bzzt boom.', 'Built different. Literally.'],
    pothole: ['Impact detected.', 'Suspension: offended.'],
    dogs: ['Canine obstacles. Evading.'],
    deal: ['Transaction complete.', 'Profit logged.'],
    win: ['Opponents offline.', 'Victory protocol.'],
    lose: ['System reboot required.'],
    chase: ['Pursuit detected.'],
    jacker: ['Threat signatures: four.'],
    rain: ['Water resistance: moderate.'],
    fast: ['Velocity optimal.'],
    pay: ['Payment received. Gratitude.exe']
  },
  vidu: {
    ride: ['Your paint job is crying, you know.', 'I\'ll ride. We\'re talking about the color though.'],
    idle: ['This truck would look so good in lehua red.', 'Paint is armor, brah.', 'Road 3 has the best light in the afternoon.', 'I painted a whole Jeep with a broom once.'],
    pothole: ['Scratch. I heard a scratch.'],
    deal: ['Spend some on paint.'],
    win: ['Not one scratch on me.'],
    lose: ['Now the truck needs paint AND you need paint.'],
    pay: ['Mahalo.']
  },
  dia: {
    ride: ['I saw this ride in the cards.', 'Don\'t worry. I know how it ends.'],
    idle: ['Someone on this road is lying to you.', 'Your aura is very pothole right now.', 'Left at the next road. Trust me. Or don\'t.', 'The cards like you today. Don\'t ruin it.', 'I see a dark truck in your future.'],
    pothole: ['Saw that coming.'],
    dogs: ['The dogs are an omen.'],
    deal: ['The cards said you\'d do that.'],
    win: ['Destiny.'],
    lose: ['I told you. Silently.'],
    chase: ['They\'re after what\'s in the trunk.'],
    jacker: ['Bad energy, that truck.'],
    pay: ['The cards approve.']
  },
  dirtyblakk: {
    ride: ['Kudoken, baby. Let\'s ride.', 'I\'m just here for the vibes and the money.'],
    idle: ['Keep it chill.', 'You see a cop out here? Me neither. Never.', 'Everything\'s about relationships.', 'Fruit for KDU. Simple.'],
    pothole: ['Easy!'],
    deal: ['That\'s business.'],
    win: ['Respect.'],
    lose: ['Whatever, man.'],
    pay: ['Cool cool.']
  },
  buffbro: {
    ride: ['BRO! Road trip!', 'Let\'s GOOO!'],
    idle: ['Bro, you skipping leg day? You drive with your legs, bro.', 'Tires on 5, bro. Best tires.', 'Protein break soon?', 'You ever bench a tire, bro? I have.'],
    pothole: ['Core engaged!', 'That\'s cardio, bro!'],
    dogs: ['Puppy gains!'],
    deal: ['Gains!'],
    win: ['FEEL THE BURN!', 'That\'s a PR, bro!'],
    lose: ['Rest day. We go again.'],
    chase: ['Sprint, bro!'],
    fast: ['LET\'S GOOO!'],
    pay: ['Protein money!']
  },
  tank: {
    ride: ['Escort mode.', 'Nobody touches the cargo.'],
    idle: ['I rent goons. Ask about the rates.', 'Armor is love.', 'Scanning tree line.', 'Quiet road. Too quiet.'],
    pothole: ['Negligible.'],
    deal: ['Secure.'],
    win: ['Threat neutralized.'],
    lose: ['Unacceptable.'],
    jacker: ['Let them come.'],
    pay: ['Contract renewed.']
  },
  maxwell: {
    ride: ['Maxwell Edison, at your service.', 'A fine vehicle. Mostly.'],
    idle: ['I\'m still figuring out what I do around here. Fruit, mostly.', 'Lilikoi or avocado, take your pick.', 'Lovely day for questionable roads.'],
    deal: ['Splendid.'],
    win: ['Bang bang.'],
    lose: ['Unfortunate.'],
    pay: ['Much obliged.']
  },
  mantis: {
    ride: ['Your vehicle is primitive. We will ride.', 'Click click. Seat accepted.'],
    idle: ['My ships are parked in the forest. Do not tell anyone.', 'Road 26 is the edge of your world.', 'Your roads have holes. Ours float.', 'Click.'],
    pothole: ['Gravity is rude.'],
    deal: ['Acceptable exchange.'],
    win: ['Fragile humans. Not you.'],
    lose: ['We will remember.'],
    pay: ['Earth currency. Curious.']
  },
  pilot: {
    ride: ['I usually see this road from above.', 'Strange being on the ground.'],
    idle: ['From up there, Eden Roc looks like a ladder.', 'I can see your house from the sky. I mean that nicely.', 'Fly Hawaii, someday. You should come.'],
    pothole: ['No turbulence like this up there.'],
    deal: ['Logged.'],
    win: ['Clean landing.'],
    pay: ['Fuel money.']
  },
  fonk: {
    ride: ['Heh heh. Hot in here.', 'Don\'t touch the balm.'],
    idle: ['Lava Guava Bomb Balm. Tell your friends.', 'You itchy? I got just the thing.', 'Everything I make is hot.', 'Sizzle sizzle.'],
    pothole: ['Careful, the balm!'],
    deal: ['Hot deal.'],
    win: ['Too hot for them.'],
    lose: ['Burned.'],
    pay: ['Heh. Nice.']
  },
  jay: {
    ride: ['Ho, you made it! I ride!', 'Truck sounds funny. I can fix that.'],
    idle: ['Your alignment stay off, brah.', 'Cliff later?', 'I fix anything with four wheels. Two wheels, ask 4Waze.', 'Hear that rattle? That\'s money for me.'],
    pothole: ['There goes the alignment.', 'I going charge you for that one.'],
    deal: ['Shoots!'],
    win: ['Ho, chee!'],
    lose: ['Ugh.'],
    pay: ['Mahalo, cuz.']
  },
  '4waze': {
    ride: ['Car? Okay. I\'m a bike guy but okay.'],
    idle: ['Nobody rides motorcycles out here. Except me.', 'Four wheels is two too many.', 'I fix bikes. Bring me bikes.'],
    pothole: ['On a bike that was a wheelie.'],
    deal: ['Nice.'],
    pay: ['Shoots.']
  },
  nonna: {
    ride: ['I bring food. You drive slow.', 'Bambino, open the window, it\'s hot.'],
    idle: ['You eat today? You look thin.', 'Spaghetti fixes everything.', 'In my day, roads had less holes.', 'Mangia when we stop.'],
    pothole: ['Mamma mia!', 'The sauce!'],
    deal: ['Brava!'],
    win: ['Nonna still has it.'],
    lose: ['Nobody touches Nonna\'s pot!'],
    pay: ['Grazie.']
  },
  dinny: {
    ride: ['A ride. I\'ll be billing myself.', 'Mind the suit.'],
    idle: ['Whatever you got, I\'ll buy it. At my price.', 'Power stuff, generators, batteries. Ask me.', 'My store in Fish Hawaii is bigger.', 'Time is money. This road is neither.'],
    pothole: ['Not the suit!'],
    deal: ['I would have paid less.'],
    win: ['Careful, this is tailored.'],
    lose: ['Put it on my tab.'],
    pay: ['A businessman respects payroll.']
  },
  dave: { ride: ['Ho, shoots! Riding with you.'], idle: ['Fish Hawaii stay going off.', 'Cliff jumping after this?', 'Plenty fish at South Point.'], pothole: ['Ho!'], win: ['Chee!'], pay: ['Mahalo.'] },
  skippy: { ride: ['Skippy in da truck!'], idle: ['You fish? You should fish.', 'Dave stole my spot again.'], pothole: ['Ho, brah!'], win: ['Shoots!'], pay: ['Mahalo, boss.'] },
  gavin: { ride: ['Hey man, I\'ll ride.'], idle: ['How bout wow, this road.', 'Grab some avocados when we stop.', 'Cowboys on later.'], deal: ['Nice.'], pay: ['Appreciate it.'] },
  rich: { ride: ['Oh, this is a vibe.'], idle: ['This all reminds me of the coast back home.', 'Botanicals everywhere out here.', 'Luxury is a fresh guava.'], deal: ['Gorgeous.'], pay: ['Thank you, darling.'] }
};

// talk in the truck about the break-in, mixed in with the idle talk
export const THEFT_TALK = {
  jessie: ['Who has a key to Ipo\'s kitchen? Think.', 'Every pound we get back is a batch Ipo can make.', 'Somebody in Eden Roc is laughing at us right now.'],
  ipo: ['They took the ice cream beans. Who takes ice cream beans?', 'I left the spare key under the pot. Everybody knows that. That\'s the problem.', 'I keep thinking about who knew I was out that night.', 'When we find them, I just want to ask why.'],
  erv: ['Hmph. Whoever did it knew what was worth taking.', 'Not me. Before you ask.', 'Thief had taste. I\'ll give them that.'],
  ryan: ['They didn\'t take my trees. Just what Ipo already picked. That\'s planning.', 'Somebody\'s been watching our street.'],
  monkey: ['If I see the thief I\'ll race them! And win!', 'Ooh ooh, maybe it was a ghost truck!'],
  jeff: ['Somebody offered me Ipo\'s spearmint for tinctures. Wouldn\'t give a name.', 'Whoever did it knows the neighborhood too well.'],
  shockbot: ['Scanning for thief. Result: everyone is a suspect.', 'Fingerprint database: not installed.'],
  vidu: ['If the thief painted their truck, I\'d know about it.'],
  dia: ['I know more than I\'m saying. You\'re not ready.', 'The card keeps coming up. Same one every time.'],
  dirtyblakk: ['Whoever did it isn\'t from outside. Trust me.'],
  buffbro: ['Bro, who steals from a puppy, bro?'],
  tank: ['Thief moved at night. Professional or lucky.'],
  maxwell: ['A thief with good timing. Suspicious.'],
  mantis: ['Your thief is careful. We respect careful. Click.'],
  pilot: ['I was flying that night. I saw a truck. That\'s all I\'ll say in front of everyone.'],
  fonk: ['Hot goods, man. Hot goods all over town.'],
  jay: ['If I fixed the thief\'s truck, I don\'t know it was the thief\'s truck.'],
  nonna: ['Stealing from a young girl\'s kitchen. In my day they would be ashamed.'],
  dinny: ['I may have bought some. I may know more. It\'ll cost you.'],
  dave: ['Ho, whoever wen do um, small kid time I woulda lickin dem.'],
  skippy: ['Nobody on dis road can keep one secret fo long.'],
  gavin: ['How bout wow, a whole kitchen.'],
  rich: ['Stealing botanicals. That\'s just rude, darling.']
};

// riders talking to each other
export const BANTER = [
  ['ipo', 'erv', ['Ipo: Fresh is the whole point.', 'Erv: Hmph. Gimmick.', 'Ipo: Says the toad who buys my lilikoi.']],
  ['ipo', 'erv', ['Erv: You smell like papaya.', 'Ipo: Thank you!', 'Erv: Wasn\'t a compliment.']],
  ['ipo', 'ryan', ['Ryan: Ice cream bean?', 'Ipo: You never share!', 'Ryan: I\'m sharing now.', 'Ipo: ...okay this is amazing.']],
  ['ryan', 'erv', ['Ryan: Rooster woke me up at three.', 'Erv: I heard. Whole street heard.']],
  ['ipo', 'monkey', ['Monkey Jockey: Race you to the next stop!', 'Ipo: We\'re in the same truck.', 'Monkey Jockey: And I\'m already winning!']],
  ['monkey', 'buffbro', ['Buff Bro: Bro, race me, bro.', 'Monkey Jockey: Ooh ooh, finally!', 'Jessie: Nobody\'s getting out.']],
  ['dia', 'ipo', ['Dia: Someone in this truck is hiding something.', 'Ipo: It\'s a snack. It\'s just a snack.']],
  ['dia', 'erv', ['Dia: Your future is very prickly.', 'Erv: Hmph. Accurate.']],
  ['shockbot', 'buffbro', ['ShockBot: Tires, Road 16.', 'Buff Bro: Tires, Road 5, bro!', 'ShockBot: Competition detected.']],
  ['shockbot', 'jay', ['Jay: Your tires stay junk, robot.', 'ShockBot: Your opinion: noted. Discarded.']],
  ['nonna', 'ipo', ['Nonna: You eat today, little dog?', 'Ipo: I had papaya.', 'Nonna: That\'s not food, that\'s a fruit.']],
  ['nonna', 'buffbro', ['Buff Bro: Got protein, Nonna?', 'Nonna: Meatballs.', 'Buff Bro: Bro. Respect.']],
  ['dinny', 'dave', ['Dinny: I\'ll buy your fish.', 'Dave: At what price?', 'Dinny: At my price.']],
  ['dave', 'skippy', ['Skippy: You took my fishing spot.', 'Dave: Was my spot first.', 'Skippy: Since when?', 'Dave: Since I sat there.']],
  ['mantis', 'pilot', ['Mystery Drone Pilot: I saw your ships from the air.', 'Mantis: You saw nothing.', 'Mystery Drone Pilot: Copy that.']],
  ['fonk', 'ipo', ['Fonk: Want some Bomb Balm?', 'Ipo: Is it fresh?', 'Fonk: It\'s HOT.']],
  ['tank', 'erv', ['Tank: Scanning for threats.', 'Erv: Found one. You\'re sitting on my foot.']],
  ['vidu', 'jay', ['Vidu: This truck needs paint.', 'Jay: This truck needs everything.']],
  ['jeff', 'ipo', ['Jeff: You got any extra guava?', 'Ipo: For tinctures?', 'Jeff: For me. I\'m hungry.']],
  ['gavin', 'rich', ['Gavin: How bout wow, this view.', 'Rich: Gorgeous, darling.']],
  ['dirtyblakk', 'dia', ['Dirty Blakk: What\'s the cards say about me?', 'Dia: Chill.', 'Dirty Blakk: Accurate.']],
  ['maxwell', 'monkey', ['Maxwell: Do you ever sit still?', 'Monkey Jockey: No!']],
  ['jay', '4waze', ['Jay: Four wheels.', '4Waze: Two wheels.', 'Jay: Four.', '4Waze: Two.']]
];

// the game brain calling it like a dungeon master
export const DM = {
  encounter: ['A truck swings across the road. Roll for it.', 'Doors open on both trucks. Nobody\'s talking. Roll.', 'The dust settles and they\'re already out. Initiative.', 'Somebody\'s about to lose their load. Roll to find out who.'],
  first: ['You swing first.', 'Your crew moves first.', 'You get the jump on them.'],
  second: ['They\'re faster. Brace yourself.', 'They swing first.', 'Bad roll. They\'re on you.'],
  scare: ['They count heads in your truck and keep driving. Smart.', 'The dark truck slows, sees your crew, and drives on.'],
  hire: ['A new rider joins the party.', 'Your crew grows by one.'],
  quit: ['No pay, no party. A rider leaves.'],
  chapter: ['A new part of Eden Roc opens up.', 'Word of you travels up the ladder.']
};
