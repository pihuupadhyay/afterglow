'use strict';

const StillroomSample = [
  ['thursday', '2026-11-26', 'The light above the sink', 'Mom called while I was washing the blue cups. The kitchen window had gone dark, and for a minute the reflection looked like another room with someone living the exact same evening. We talked about the lemon cake, then somehow about nothing at all, which was what I needed.', 'tender', ['family', 'kitchen']],
  ['river', '2026-11-23', 'The long way home', 'I followed the canal instead of taking the bus. A runner said good evening, a dog refused to move, and the whole street smelled like rain before it started. I got home with wet shoes and didn’t mind.', 'quiet', ['walks', 'rain']],
  ['cake', '2026-11-18', 'Lemon cake, second try', 'The cake stayed in the tin this time. Mom says to rub the lemon peel into the sugar first. I brought two slices to the window and ate one standing in the kitchen with the lights off.', 'bright', ['family', 'kitchen', 'making']],
  ['letter', '2026-11-12', 'An address I almost forgot', 'Found an old postcard in a notebook, still addressed to the old flat. I could remember the stairwell more clearly than the rooms. Sent Mom a photo of it after dinner.', 'tender', ['family', 'places']],
  ['alley', '2026-11-04', 'Rain caught me by the bookshop', 'Too much rain to keep walking. The bookshop had taken its display inside, so I stood in the doorway and watched the water gather along the curb. The streets looked freshly painted on the way home.', 'restless', ['rain', 'walks', 'places']],
  ['soup', '2026-10-28', 'Enough soup for tomorrow', 'Made more soup than the pot could comfortably hold. In the kitchen I opened the window anyway; the steam hung there for half a minute before it moved. I put a bowl in the fridge for later.', 'quiet', ['making', 'kitchen']]
].map(([id, date, title, body, mood, tags]) => ({ id, date, title, body, mood, tags }));
