import { normalize } from '../shared/fuzzy';

const RAW = `
apple, banana, pizza, hamburger, hot dog, taco, sushi, donut, cupcake, birthday cake, ice cream, popcorn,
pretzel, cheese, sandwich, spaghetti, pancake, waffle, cookie, lollipop, watermelon, pineapple, strawberry,
cherry, carrot, broccoli, mushroom, avocado, coconut, egg, bacon, french fries, milkshake, coffee, teapot,
toaster, microwave, refrigerator,
cat, dog, fish, bird, horse, cow, pig, sheep, chicken, duck, penguin, owl, eagle, parrot, flamingo, peacock,
giraffe, elephant, lion, tiger, zebra, kangaroo, koala, panda, monkey, gorilla, snake, turtle, frog,
crocodile, shark, whale, dolphin, octopus, jellyfish, crab, lobster, snail, butterfly, spider, bee, ladybug,
ant, mosquito, bat, squirrel, hedgehog, rabbit, mouse, unicorn, dragon, dinosaur, mermaid,
robot, alien, ghost, vampire, zombie, wizard, witch, pirate, ninja, astronaut, cowboy, clown, king, queen,
princess, knight, superhero, scarecrow, snowman,
house, castle, igloo, tent, lighthouse, windmill, pyramid, bridge, skyscraper, barn, treehouse, volcano,
island, mountain, waterfall, rainbow, tornado, lightning, cloud, sun, moon, star, planet, comet, beach,
desert, forest, cave, river, ocean, campfire, fireworks,
car, bus, train, airplane, helicopter, rocket, bicycle, skateboard, motorcycle, submarine, sailboat, tractor,
ambulance, fire truck, hot air balloon, parachute, scooter, roller coaster, ferris wheel,
guitar, piano, drum, trumpet, violin, microphone, headphones, television, laptop, smartphone, camera,
lightbulb, battery, magnet, telescope, microscope, compass, clock, hourglass, alarm clock, calendar,
umbrella, sunglasses, backpack, suitcase, wallet, key, lock, ladder, hammer, screwdriver, saw, scissors,
paintbrush, pencil, crayon, envelope, book, newspaper, map, globe, trophy, medal, crown, diamond, ring,
necklace, glasses, hat, sock, shoe, boot, glove, scarf, tie, dress, pajamas, toothbrush, shower, bathtub,
toilet, bed, pillow, couch, chair, table, lamp, candle, mirror, window, door, fence, mailbox,
basketball, football, baseball, tennis, bowling, golf, hockey, boxing, skiing, surfing, swimming, karate,
yoga, juggling, fishing, camping, dancing, sleeping, sneezing,
heart, skull, bone, brain, eye, nose, mouth, ear, tooth, hand, foot, muscle, mustache, beard,
snowflake, leaf, flower, cactus, palm tree, sunflower, rose, pumpkin, christmas tree, acorn, spiderweb,
anchor, treasure chest, sword, shield, bow and arrow, cannon, bomb, dynamite, magic wand, crystal ball,
cauldron, broom, potion, haunted house, graveyard,
traffic light, stop sign, wheelchair, shopping cart, vending machine, piggy bank, cash register,
birthday party, wedding, selfie, high five, thumbs up, tug of war, hide and seek,
black hole, time machine, vacuum cleaner, washing machine, sewing machine
`;

export const WORD_POOL: string[] = [
  ...new Set(
    RAW.split(',')
      .map((w) => w.trim())
      .filter(Boolean),
  ),
];

export const KNOWN_WORDS = new Set(WORD_POOL.map(normalize));

export function pickWords(n: number, exclude: Set<string>): string[] {
  const pool = WORD_POOL.filter((w) => !exclude.has(w));
  const src = pool.length >= n ? pool : WORD_POOL;
  const out: string[] = [];
  while (out.length < n) {
    const w = src[Math.floor(Math.random() * src.length)];
    if (!out.includes(w)) out.push(w);
  }
  return out;
}
