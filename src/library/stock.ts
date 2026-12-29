import type { Book } from '../data/books'
import { CATALOGUE } from './catalogue'
import { toneOf } from '../art/paintings'
/* The other titles on the shelves: invented series that give each department its own stock.
   title | author | scene | actor | cover colour | lettering colour | volumes. Scenes and actors come from the drawing kit. */
export interface Series { id: string; dept: string; title: string; author: string; back: string; ink: string; vols: number; book: Book; reads?: string }
const T: Record<string, string> = {
  'kids-family': `Biscuit the Brave|Nell Abery|garden.day|fox|#f2a33a|#4a1f10|6
The Upside-Down Zoo|Olu Baptiste|jungle.day|elephant|#4fa36b|#fff6d8|4
Mouse Post|Greta Lindqvist|field.dusk|mouse|#d8574a|#fff1cf|7
Polly and the Tin Whale|Sam Orchard|sea.day|boat|#3a8fb7|#fff3c8|3
Goodnight, Little Volcano|Inés Robledo|mountain.night|moonface|#2f3f7a|#ffd98a|1
Hooray for Turnip!|Bram Hollis|village.day|hare|#e9d27a|#7a2230|5
My Sister Is a Kite|Priya Menon|sky.day|kite|#7fc4d8|#8c1f2f|2
Seven Sleepy Lions|Zuri Kamau|savanna.night|lion|#3c4f74|#ffe2a0|1
Bear Borrows a Ladder|Tomas Eklund|forest.day|tortoise|#8a5a34|#fff0cf|4
Duck, Duck, Detective|Millie Farrow|river.day|bird|#f6e3b0|#1f5a5e|8
The Whale Who Lost Tuesday|Ottoline Reyes|sea.night|boat|#24466b|#ffe9b0|1
Grandpa Builds a Balloon|Kit Sorrell|sky.day|airship|#e8563c|#fff4d8|1
One Hundred Sheep, One Yawn|Maja Lind|field.night|hare|#38507a|#f7e6bf|1`,
  'comedy-life': `Flat 4B|Dana Whitlock|room.dusk|cat|#e56b4f|#fff3dc|9
Mildly Heroic|Gus Pemberton|city.day|tub|#f3c13f|#2a2540|6
Auntie Knows Best|Rukmini Shah|room.day|pot|#b8325a|#ffe7b8|5
The Long Lunch|Aldo Ferri|paris.day|book|#e9dcc0|#8e2a1c|1
Bad at Gardening|Hetty Croft|garden.day|tortoise|#6f9a4a|#fffbe0|4
Mondays, Mostly|Ken Adachi|city.storm|bird|#5a7386|#fff0c8|7
Nobody Fed the Parrot|Lola Marín|room.day|bird|#2f8f7a|#ffe27a|3
Second-Best Man|Declan Rourke|palace.dusk|bell|#2b3a5c|#f7c9a0|2
Instant Noodles for One|Hye-jin Pak|tokyo.night|pot|#f0eee6|#d0352b|8
Tenants of the Top Shelf|Nadia Brandt|room.dusk|cat|#d9a62e|#2c1a24|1
My Scooter Has Opinions|Enzo Bellini|paris.day|bell|#2f8d8a|#fff1cf|3
The Committee for Biscuits|Harriet Poole|room.day|pot|#efe3cb|#8a3324|1`,
  'manga-east-asian': `Iron Petals|Mika Sorano|tokyo.dusk|robot|#f7f4ec|#c81f3a|12
Moonlit Swordline|Kenji Aratake|mountain.night|star|#20243f|#ffe08a|14
After-School Ghosts|Yui Hoshino|room.night|ghost|#6a4f9a|#fff6e0|9
Dumpling Alley|Chen Boyi|market.night|pot|#e2472f|#fff2cc|6
Hana to Raiden|Sato Minori|garden.dusk|lantern|#f2a9bd|#5a1f3a|8
Court of Nine Cranes|Lin Qiao|palace.day|bird|#1f6b5a|#f6dfa0|7
Level Zero Porter|Kang Do-yun|cave.night|gate|#14233a|#5fe0ff|11
Slow Train to Aomori|Tetsuo Hiraga|train.night|bell|#e8e2d2|#25455a|1
Paper Umbrella Days|Aoi Tachibana|city.storm|sail|#7fb6c8|#3a1f2f|5
Tiger Mail|Baek Seo-yeon|mountain.snow|tiger|#f08a2c|#1d1a18|10
Kitchen of the Fifth Prince|Zhao Meiling|palace.dusk|pot|#a3262f|#ffe5ae|6
Goalkeeper Zero|Daichi Mori|field.dusk|star|#0f7a4a|#fffbe6|13
The Swordsmith’s Quiet Son|Ryo Kanda|mountain.snow|star|#e9e4da|#1f2430|4
River of Paper Lanterns|Wen Suyin|river.night|lantern|#1a2a44|#ffc46a|1
Octopus Homeroom|Emi Takase|sea.day|boat|#e0485a|#fff6e4|7`,
  'superhero-western': `Halfway Heroes|Marcus Teal|city.night|star|#1d3f8f|#ffd84a|12
The Crimson Commuter|Ada Kowalski|station.night|airship|#b81f2a|#fff4d6|8
Doctor Tomorrowish|Phil Ransome|city.dusk|glass|#f2b52e|#20304f|7
Lady Static|Renée Dubois|city.storm|radio|#4a2f8a|#8ff0ff|9
Kid Gravity|T. J. Osgood|sky.day|airship|#2f9ad0|#fff6cc|6
Rooftop Garden Club|Imani Cole|city.day|baobab|#5f8f4a|#fff3cf|3
Notes from a Small Van|Eliot Marsh|field.dusk|coin|#e6d3ac|#7a3a1c|1
Dusty Rose and the Rail Baron|Cole Hatcher|station.dusk|bell|#a2562a|#ffe9b8|5
Six Bullets, No Aim|Wade Tully|savanna.dusk|bell|#d9a441|#4a1c10|4
Paper Cuts|Noa Feldman|room.night|book|#f4efe2|#1f1f24|2
The Mighty Meh|Gil Sandoval|city.day|elephant|#7d8f9a|#fff1c0|10
The Man Who Caught the Moon|Josiah Crane|city.night|star|#1a2238|#f6d684|1
Last Stage to Mercy|Etta Boone|savanna.dusk|bell|#b5552a|#fff0d2|1
Understudy|Lena Hartwell|city.dusk|gate|#3b2a55|#ffcf8a|4`,
  'fantasy-adventure': `The Salt Crown|Elowen Marsh|castle.dusk|dragon|#3a1f4a|#f0cf86|6
Thornwick|Jasper Quill|forest.night|owl|#1f3f34|#d9e7b0|5
Lanternwright|Isolde Farrow|cave.night|lantern|#6a2f1c|#ffd98a|4
A Map of Unfound Places|Corin Blythe|sea.dusk|map|#e4d2a4|#5a2a1a|1
Wyrmspire Academy|Petra Lund|castle.day|dragon|#2f5f8f|#ffe9ae|9
Hollow King, Hungry King|Dorian Vex|castle.night|gate|#17171d|#d64a3a|7
The Tide Witch’s Daughter|Marisol Reyes|sea.storm|boat|#1f6f7f|#ffe6c4|3
Unicorns of the Night Bus|Fern Oduya|city.night|star|#8f3f7a|#ffe27a|5
Compass Rose|Hugo Lestrange|river.day|raft|#d28a3a|#2a2f45|6
Stonebreath|Ingrid Vahl|mountain.storm|dragon|#5a626b|#ffd49a|8
The Drowned Library|Aurelia Finch|sea.night|book|#17343c|#d9e9cf|1
A Crown for the Ferry Girl|Tamsin Rook|river.dusk|boat|#8a4a2c|#ffe6b8|3
Wolves Do Not Knock|Bastian Holt|forest.snow|owl|#c9d3d6|#22303a|1`,
  'scifi-cyberpunk': `Orbit Nine|Kwesi Arden|sky.night|airship|#101a3a|#ffcf5a|8
Ghost in the Vending Machine|Rei Nakamoto|tokyo.night|robot|#e83f8a|#fdf6ff|6
Kepler Street|Anneliese Voigt|city.night|star|#2f5f9f|#fff0c0|5
The Clock Smugglers|Tobias Renn|station.night|coin|#8a5a2c|#ffeab8|4
Chrome Sparrow|Zane Okafor|tokyo.storm|bird|#0f1f26|#4ff0d8|10
My Toaster, the Admiral|Pip Danvers|room.day|robot|#f4a83a|#2f1f3a|3
Red Dust Post Office|Soraya Vance|savanna.dusk|letter|#c24a28|#ffe9c8|2
Last Signal from Io|Matteo Greco|sky.storm|radio|#3a2f5f|#ffb85a|1
Paradox & Sons|Evelyn Strand|library.dusk|bell|#e9e2d0|#1f3f5a|7
Neon Monks|Tenzin Dorje|tokyo.dusk|gate|#6a1f7a|#ffd24a|9
Tenth Colony, No Weather|Ilse Varga|mountain.night|star|#6b2a24|#ffd9a8|1
Elevator to the Tide|Noor Rahmani|sea.dusk|airship|#1c5a66|#ffe9c4|2
Soft Machines|Yusuf Adeyemi|tokyo.night|robot|#efe9dc|#c23a4a|1`,
  'mystery-thriller': `Inspector Moth|Beatrix Crane|city.night|glass|#2a2a38|#f0d28a|11
Murder at the Puppet Hotel|Lionel Fitch|palace.night|gate|#7a1f2a|#ffe8bc|1
The Quiet Accomplice|Sunniva Berg|room.night|letter|#d9d4c8|#7a1c1c|4
Fog Over Harrow Lane|Cyril Ames|city.storm|lantern|#4f6470|#fff2cf|6
Forty Locked Doors|Yasmin Haddad|station.night|gate|#1f4a4f|#ffc98a|3
The Alibi Club|Rosalind Dray|library.night|book|#b0702a|#24140c|8
Cold Tea Case Files|Nirmal Sen|room.dusk|pot|#e8c77a|#5a1a22|7
What the Ferryman Saw|Lars Holmgren|river.night|boat|#12303f|#d8efe8|2
Half a Fingerprint|Dominic Shaw|city.dusk|glass|#c2402c|#fff3da|5
The Seventh Chair|Agathe Morel|palace.dusk|bell|#5a3a5f|#ffe3b0|1
The Lighthouse Has No Keeper|Greer Tolland|sea.storm|lantern|#2c3f4a|#f2e3bd|1
A Study in Candle Smoke|Percival Ayre|room.night|lantern|#3a1a1c|#f0c987|1
Eleven Umbrellas|Odile Garance|city.storm|gate|#b8b09a|#1f2a33|1`,
  'horror-supernatural': `The Well Remembers|Silas Crowe|village.night|gate|#1c2a24|#d2e6a8|3
Midnight at Marrow Hall|Vesper Lane|castle.night|ghost|#2f1f3f|#e9d9ff|7
Polite Monsters|Dot Hargreave|room.night|spider|#5f7f3a|#fff5cf|6
Salt the Windows|Moira Kell|sea.storm|bell|#24404f|#ffe0a4|2
Teeth in the Attic|Rufus Blackwood|room.storm|owl|#7a2a1c|#ffe9c0|4
The Grinning Orchard|Ophelia Nash|garden.night|lantern|#c9641f|#1c120c|5
Séance on Platform Two|Emil Novak|station.night|ghost|#e2dcc8|#3a1f3f|1
Things My Shadow Said|Ines Duarte|city.night|cat|#17171c|#ff8a5a|8
Bone Orchard Lullaby|Thaddeus Finch|forest.night|owl|#3f4f5f|#fff0c8|3
What the Scarecrow Counted|Eben Lorne|field.dusk|owl|#8a4a1c|#ffe9b8|1
The Door Below the Stairs|Constance Wray|room.night|gate|#14181c|#e4573a|2
Feed the Crows First|Magda Zimny|forest.storm|bird|#d8d2c0|#1a1a1c|1`,
  'romance-drama': `Two Tickets to Lisbon|Clara Vieira|sea.dusk|boat|#f29a7a|#5a1c34|3
The Florist’s Apology|Juliet Marsh|garden.day|letter|#e7a7b6|#6a1f3a|1
Sundays with Tomasz|Halina Zielińska|room.day|book|#e9dcb8|#3f5a4a|4
Almost Neighbours|Omar Fathi|city.dusk|bird|#5f9ab0|#fff1d0|6
The House on Quince Street|Leonora Pell|village.day|pot|#8f9f5a|#fff7dc|2
Letters We Didn’t Send|Amara Obi|room.night|letter|#3f3a5f|#ffd0c0|5
A Sister for Winter|Birgit Solheim|mountain.snow|star|#dbe4ea|#2f3f5f|1
Dance Lessons at the Laundromat|Ravi Malhotra|city.night|star|#c2375a|#ffe6b0|3
What Grandfather Planted|Lucía Ferrer|garden.dusk|baobab|#6a7f3f|#fff0c0|2
Slow Hello|Mina Kwon|paris.day|cat|#f6ead8|#b03a4a|7
The Violin at Number Twelve|Elise Moreau|paris.dusk|bell|#7a2436|#fbe3c0|1
Before the Last Ferry|Theo Nikolaidis|sea.dusk|boat|#e9a35c|#3a2030|1
Plum Rain|Sakiko Endo|garden.storm|lantern|#5d6f8a|#fbeede|2`,
  'action-martial': `Fist of the Falling Leaf|Hong Zhilan|mountain.dusk|star|#b8261f|#ffe39a|10
Overtime Heroes|Jorge Villalba|field.dusk|coin|#1f5fa8|#fff27a|9
The Ronin Accountant|Shun Kuroda|city.night|coin|#e9e3d2|#a81f24|8
Nine Rings of Bao|Xu Lianhua|palace.dusk|bell|#d08a1f|#3a1410|6
Shieldbreaker|Astrid Haugen|castle.storm|dragon|#3f4a57|#ffd37a|7
Corner Kick Queens|Tolu Bankole|field.day|star|#1f8a4f|#fff8d8|5
Tournament of Teacups|Mei Ashford|palace.day|pot|#7fb09a|#4a1f1a|4
Red Glove|Sal Moretti|city.dusk|gate|#a01f2f|#fff3e0|11
Tide Runner|Kalani Mahoe|sea.day|sail|#1f8fa3|#fff1a8|3
The Mountain Does Not Bow|Tenzing Lhamo|mountain.snow|gate|#dfe3e2|#8c1f22|1
Ten Seconds to Midnight Mile|Carla Duarte|city.night|star|#1c2f6a|#ffd24a|3
Sword of the Salt Road|Idris Benali|savanna.dusk|bell|#c98a3a|#38150f|5`,
  educational: `How Bridges Stand Up|Eng. Rosa Lindt|river.day|gate|#3a7fb0|#fff6d0|1
The Cell Next Door|Dr. Femi Adewale|room.day|glass|#5aa05a|#fffbe0|4
Rivers of Empire|Samira Aziz|river.dusk|boat|#a86a2f|#fff0cc|5
Fractions Are Friendly|Uma Pillai|market.day|coin|#f2b83a|#3a1f4f|6
Volcano Notebook|Leif Aronsen|mountain.dusk|map|#c2452a|#ffeec2|2
A Short History of Paper|Wen Jiahui|library.day|books|#e8dcc0|#6a2a1c|1
Marie at the Bench|Colette Garnier|room.night|glass|#2f3f5f|#bff0d8|1
Weather, Explained|Gil Thornbury|sky.storm|airship|#6f8fa8|#fff7c8|3
Ten Ways to Count|Nomsa Dlamini|savanna.day|star|#e0702c|#fff2c0|7
The Bee Atlas|Hedda Vinter|garden.day|kite|#e9c23a|#2f2414|2
The Clock Inside You|Dr. Hana Willems|room.day|glass|#1f4f5c|#ffe7b4|1
How to Read the Night Sky|Omar Siddiqui|field.night|star|#121b3a|#f5dca0|1
The Whale Fall|Ingrid Sato|sea.day|boat|#0f4a63|#e7f1e2|1`,
  'folklore-mythology': `Baba Yaga’s Spare Hut|Irina Volkova|forest.dusk|owl|#7a3a1f|#ffe6b0|4
The Serpent and the Sun|Tlalli Moreno|jungle.dusk|dragon|#d0622a|#2f1a10|5
Selkie Winter|Ailsa Munro|sea.night|star|#2a4a63|#e6efe0|2
The Drum That Woke the River|Kofi Mensah|river.day|croc|#1f7a5f|#ffe08a|3
Twelve Moons of Anahit|Lusine Petrosyan|mountain.night|moonface|#4a2f6a|#ffdfa0|6
Hodja Rides Backwards|Emre Yıldız|village.day|coin|#e6b84a|#5a2414|7
The Glass Mountain|Wanda Kosek|mountain.day|gate|#a9c6d6|#2f2f55|1
Coyote Owes Money|Ray Begaye|savanna.night|fox|#c9742f|#fff0cc|5
Tales from the Banyan|Malini Iyer|village.dusk|baobab|#3f6a3a|#ffe9b4|8
The Deer with Golden Antlers|Anya Petrova|forest.dusk|fox|#5a3a1c|#ffdf9a|1
Seven Gates of Inanna|Layla Nasser|palace.dusk|gate|#a8432a|#ffe8bc|1
The Turtle Who Carried the Island|Leilani Kahale|sea.day|tortoise|#2a7f86|#fff0c4|2`,
  'special-collections': `Rickshaw Nights|Tanvir Hasan|city.night|lantern|#c21f4a|#ffe07a|4
Sundarban Letters|Ruma Biswas|jungle.dusk|tiger|#1f5a44|#ffd98a|3
The Weaver of Jamdani|Shirin Akhter|village.day|kite|#e8dcc4|#8a1f3a|1
Monsoon Sketchbook|Arko Sen|river.storm|boat|#4a6f86|#fff2cf|2
Penny Marvels, Bound|Anonymous|city.dusk|airship|#5a2f1c|#e9c884|9
The Zine Table|Library Studio|room.day|books|#f3efe4|#c23a2a|6
Songs of the Niger Delta|Ebi Preye|river.dusk|croc|#d9822c|#26160f|2
First Printings|Library Studio|library.night|book|#2a1c14|#dcb56a|8
Kite Makers of Old Dhaka|Farhan Kabir|sky.dusk|kite|#ef8a3c|#3a1420|1
The Boatman’s Ledger|Mahbub Alam|river.dusk|boat|#d9b36a|#4a1c1a|1
Tales from the Jute Mill|Nasrin Hoque|city.dusk|gate|#6a3a24|#f6dca8|2
The Collector’s Butterflies|Library Studio|garden.day|kite|#e7dfc9|#2f4a3a|1`,
}
const dark = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 128 }
export const SERIES: Series[] = [
  ...CATALOGUE.map((e, i): Series => ({ id: e.book.id, dept: e.dept.id, title: !e.book.scan && e.series.length > 2 && !e.book.lang && i % 2 ? e.series : e.book.title, author: e.artist, back: e.book.c[0], ink: dark(e.book.c[0]) ? '#fff2d2' : '#22140c', vols: e.book.scan ? 1 : 2 + (e.reads % 6), book: e.book, reads: e.book.id })),
  ...Object.entries(T).flatMap(([dept, t]) => t.split('\n').map((l, i): Series => { const [title, author, bg, actor, back, ink, v] = l.split('|'), id = 's-' + dept + i; return { id, dept, title, author, back, ink, vols: +v, book: { id, dept, title, author, desc: '', c: [back, ink], cover: [bg, `${actor}:${i % 3 === 0 ? '.62' : i % 3 === 1 ? '.4' : '.5'}:${actor === 'train' || actor === 'airship' ? '1.05' : '1.3'}${actor === 'kite' || actor === 'star' || actor === 'airship' ? ':::.34' : actor === 'lantern' ? ':::.24' : ''}`], cast: {}, beats: [] } } })),
].map(s => { const t = toneOf(s.id); return t ? { ...s, back: t, ink: '#f6ead2' } : s })
export const seriesOf = (dept: string) => SERIES.filter(s => s.dept === dept)
export { PUBLISHERS } from '../art/jacket'
