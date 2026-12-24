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
black hole, time machine, vacuum cleaner, washing machine, sewing machine,
bagel, burrito, cheeseburger, chicken nugget, corn dog, croissant, dumpling, fried egg, gingerbread man, grapes,
hot sauce, jelly bean, ketchup, lemonade, lemon, mango, meatball, nachos, noodles, onion, peach, peanut butter,
pear, peas, pepperoni, pickle, pie, potato, ramen, salad, salt shaker, sausage, smoothie, soup, steak, taco truck,
toast, tomato, tortilla chips, birthday candle, cotton candy, candy cane, chocolate bar, gumball machine,
marshmallow, popsicle, pudding, cereal, corn on the cob, frying pan, rolling pin, blender, chopsticks, fork,
spoon, knife, lunchbox, picnic, barbecue, food truck, kebab, fortune cookie, baguette, garlic, chili pepper,
eggplant, cauliflower, lettuce, kiwi, blueberry, raspberry, apricot, cinnamon roll, s'more, sprinkles,
alpaca, anteater, armadillo, beaver, bison, bulldog, camel, caterpillar, chameleon, cheetah, chipmunk, cobra,
crow, deer, dragonfly, earthworm, firefly, flamingo, fox, goat, goldfish, goose, grasshopper, hamster, hippo,
hummingbird, hyena, iguana, lizard, llama, mole, moose, narwhal, ostrich, otter, panther, pelican, platypus,
polar bear, poodle, porcupine, puffin, raccoon, rhino, rooster, scorpion, seahorse, seal, skunk, sloth,
starfish, stingray, swan, tadpole, toucan, turkey, walrus, wolf, woodpecker, worm, yak, sea turtle, pufferfish,
clownfish, hermit crab, bulldozer, guinea pig, praying mantis, cockroach, centipede, bumblebee,
bigfoot, cyclops, elf, fairy, genie, goblin, griffin, leprechaun, loch ness monster, minotaur, mummy, ogre,
pegasus, phoenix, sphinx, troll, werewolf, yeti, tooth fairy, santa claus, easter bunny, grim reaper,
abominable snowman, frankenstein, kraken, centaur,
astronaut, ballerina, barber, chef, detective, doctor, farmer, firefighter, lifeguard, magician, mailman,
mechanic, nurse, painter, plumber, police officer, scientist, teacher, waiter, dentist, lumberjack, sailor,
surgeon, referee, cheerleader, mime, dj, rock star, sumo wrestler, bodybuilder, caveman, viking, samurai,
gladiator, pharaoh, knight in armor, babysitter, zookeeper, beekeeper, juggler, ventriloquist, tightrope walker,
airport, aquarium, bakery, bank, barbershop, bowling alley, carnival, circus, city, classroom, construction site,
dentist office, farm, gas station, gym, hospital, hotel, jail, kitchen, laundromat, library, mall, museum,
movie theater, office, park, parking lot, playground, post office, prison, restaurant, school, stadium,
supermarket, swimming pool, theme park, train station, zoo, bathroom, attic, basement, garage, elevator,
escalator, staircase, chimney, balcony, fountain, statue of liberty, eiffel tower, great wall, leaning tower,
stonehenge, space station, moon landing, north pole, jungle, swamp, glacier, iceberg, meadow, oasis, quicksand,
canyon, hot spring, coral reef, sand castle, snow globe, sunrise, sunset, eclipse, earthquake, hurricane,
blizzard, flood, meteor, aurora, constellation, galaxy, ufo, satellite, crater, geyser, puddle, avalanche,
airship, blimp, canoe, cruise ship, dump truck, forklift, garbage truck, go kart, jet ski, kayak, limousine,
monster truck, pickup truck, police car, race car, rowboat, school bus, segway, snowmobile, spaceship, taxi,
tank, tow truck, tricycle, unicycle, wagon, zeppelin, pogo stick, rollerblades, sled, surfboard, wheelbarrow,
cable car, steam train, pirate ship, raft, hovercraft, jetpack, conveyor belt, drawbridge,
accordion, bagpipes, banjo, bell, cello, clarinet, cymbals, flute, gong, harmonica, harp, maracas, saxophone,
tambourine, triangle, trombone, tuba, ukulele, xylophone, record player, boombox, jukebox, karaoke, metronome,
calculator, cell tower, computer mouse, controller, drone, flashlight, keyboard, printer, projector, radio,
remote control, satellite dish, solar panel, speaker, thermometer, usb stick, video game, walkie talkie,
webcam, wifi, robot vacuum, virtual reality, 3d glasses, power outlet, extension cord, light switch,
password, email, emoji, hashtag, loading bar, error message, screenshot, podcast, livestream, meme,
anvil, axe, bucket, chainsaw, clothespin, drill, duct tape, fishing rod, flashlight, funnel, glue, hose,
lasso, lawn mower, magnifying glass, measuring tape, mop, nail, paperclip, pitchfork, plunger, rake, rope,
safety pin, shovel, sponge, stapler, tape, thumbtack, toolbox, tweezers, wrench, zipper, padlock, pulley,
chain, net, trap, mousetrap, slingshot, boomerang, binoculars, periscope, parachute,
apron, bathrobe, beanie, belt, bikini, bow tie, bracelet, cape, cowboy hat, crocs, diaper, earrings,
flip flops, hoodie, high heels, jeans, kilt, lipstick, mittens, monocle, overalls, ponytail, raincoat,
sandals, sombrero, sweater, swimsuit, top hat, tutu, tuxedo, uniform, wedding dress, wig, wristwatch,
hard hat, life jacket, scuba diver, gas mask, eye patch, ski mask, headband, fanny pack, toupee, mohawk,
afro, braids, bald, mullet, dreadlocks, ponytail, pigtails, unibrow, freckles, dimples, tattoo,
alarm, bandage, bubble bath, bunk bed, chandelier, clothesline, crib, curtain, doorbell, dresser, fan,
fireplace, hammock, hanger, iron, keyhole, ladder, mailbox, nightlight, ottoman, rocking chair, rug,
shelf, sink, sofa, staircase, stool, thermostat, trash can, wardrobe, welcome mat, wind chime, bookshelf,
coat rack, laundry basket, lava lamp, picture frame, rubber duck, shower curtain, sleeping bag, teddy bear,
archery, arm wrestling, badminton, ballet, bungee jumping, cartwheel, cheerleading, cricket, curling, darts,
dodgeball, fencing, figure skating, frisbee, gymnastics, hula hoop, ice skating, jump rope, kickball,
limbo, marathon, paintball, ping pong, pole vault, rock climbing, rowing, rugby, scuba diving,
skydiving, snowboarding, soccer, softball, trampoline, volleyball, water polo, weightlifting,
wrestling, zip line, bowling ball, golf cart, hockey puck, home run, slam dunk, touchdown, penalty kick,
crying, laughing, yawning, shivering, sweating, snoring, burping, hiccups, daydreaming, sleepwalking,
tiptoeing, crawling, jumping, running, flexing, waving, pointing, hugging, kissing, clapping, praying,
shrugging, sneaking, eating, drinking, cooking, baking, painting, singing, whistling, knitting, gardening,
vacuuming, mopping, ironing, shopping, texting, typing, reading, writing, studying, voting, hitchhiking,
moonwalk, breakdancing, belly flop, cannonball, piggyback ride, pillow fight, snowball fight, food fight,
water balloon, slip and slide, musical chairs, leapfrog, hopscotch, peekaboo, rock paper scissors,
arm, armpit, belly button, blood, chin, elbow, eyebrow, eyelash, finger, fingerprint, fist, forehead,
heartbeat, heel, hip, knee, knuckle, lips, lungs, neck, nostril, rib, shoulder, skeleton, skin, spine,
stomach, thumb, toe, tongue, wrist, zit, bruise, broken arm, black eye, goosebumps, sunburn, bad breath,
bamboo, bonsai, bush, clover, coral, daisy, dandelion, fern, four leaf clover, grass, hay, ivy, lily,
lotus, maple leaf, moss, mushroom, oak tree, orchid, pine cone, seaweed, seed, stump, thorn,
tulip, venus flytrap, vine, weed, willow, christmas lights, wreath, jack o lantern, haystack, tree stump,
alien abduction, angel, devil, halo, horseshoe, voodoo doll, ouija board, tarot card, crystal, ghost ship,
haunted mirror, magic carpet, magic hat, invisibility cloak, love potion, spell book, treasure map, wishing well,
x marks the spot, pirate flag, message in a bottle, buried treasure, gold coin, gold bar, jewel,
arrow, balloon, banner, barcode, bow, bubble, button, checkmark, crosshair, dice, domino, exclamation mark,
fortune teller, gift, hashtag, infinity, jigsaw puzzle, kite, label, lightning bolt, maze, megaphone,
peace sign, playing card, question mark, rubiks cube, spiral, target, tic tac toe, yo yo, zigzag,
bingo, board game, chess, checkers, crossword, jenga, marbles, slot machine, teeter totter,
see saw, merry go round, bumper cars, carousel, claw machine, haunted ride, water slide, lazy river,
action figure, building blocks, doll, dollhouse, jack in the box, lego, play dough, rocking horse,
spinning top, stuffed animal, toy soldier, water gun, nerf gun, slinky, rubber band, whoopee cushion,
coffin, tombstone, bat signal, spotlight, disco ball, red carpet, award show, paparazzi, autograph,
movie star, director, clapperboard, popcorn bucket, 3d movie, ticket, stage, curtain call, encore,
time out, detention, report card, homework, backpack, chalkboard, eraser, globe, graduation, diploma,
lunch lady, school bell, spelling bee, science fair, field trip, recess, yearbook, locker, ruler, protractor,
traffic jam, road trip, speed bump, toll booth, crosswalk, fire hydrant, manhole, parking meter, pothole,
street lamp, billboard, bus stop, subway, skyscraper, highway, roundabout, gps, flat tire, car wash,
car seat belt, steering wheel, license plate, windshield wiper, rearview mirror,
birthday hat, cake smash, party popper, confetti, gift wrap, wedding cake, first date, proposal, honeymoon,
baby shower, family photo, sleepover, campfire story, roast marshmallow, scavenger hunt, treasure hunt,
lemonade stand, garage sale, yard sale, bake sale, flea market, black friday, new years eve, valentine,
leap year, april fools, thanksgiving, halloween, hanukkah, easter egg, fourth of july, birthday card,
brain freeze, sugar rush, food coma, hangry, beauty sleep, bad hair day, monday morning, midlife crisis,
couch potato, night owl, early bird, bookworm, party animal, drama queen, social butterfly, copycat,
cold feet, butterflies in stomach, piece of cake, raining cats and dogs, elephant in the room, hot potato,
spill the beans, break the ice, under the weather, cloud nine, top dog, hit the road, bite the bullet
`;

// Kid mode: short words that are also easy to draw and to spell. All of them are in the main list too.
const RAW_KID = `
pizza, taco, donut, egg, pie, soup, toast, lemon, pear, peas, cat, dog, fish, bird, horse, cow, pig, sheep,
duck, owl, lion, tiger, zebra, panda, snake, frog, shark, whale, crab, snail, bee, ant, bat, mouse, fox, worm,
robot, alien, ghost, witch, clown, king, queen, elf, fairy, mummy, house, tent, barn, cave, cloud, sun, moon,
star, beach, river, ocean, car, bus, train, sled, wagon, taxi, tank, raft, drum, piano, bell, harp, clock, key, lock,
book, map, crown, ring, hat, sock, shoe, boot, glove, scarf, tie, dress, belt, cape, bed, couch, chair, table, lamp,
door, fence, sink, rug, fan, heart, skull, bone, brain, eye, nose, mouth, ear, tooth, hand, foot, arm, leaf, rose,
grass, seed, sword, bomb, broom, bow, arrow, kite, dice, doll, lego, gift, yo yo, fork, spoon, knife, axe, rope,
net, mop, nail, farm, zoo, park, angel, beard, wig, camel, deer, goat, seal, swan, wolf, llama, bagel, onion, peach
`;

export const WORD_POOL: string[] = [
  ...new Set(
    RAW.split(',')
      .map((w) => w.trim())
      .filter(Boolean),
  ),
];

export const KID_POOL: string[] = RAW_KID.split(',').map((w) => w.trim());

export const KNOWN_WORDS = new Set(WORD_POOL.map(normalize));

/** Pick `n` distinct words from `words`, skipping `exclude`. Once nearly all of them have been seen, they're forgotten. */
export function pickWords(n: number, exclude: Set<string>, words = WORD_POOL): string[] {
  let pool = words.filter((w) => !exclude.has(w));
  if (pool.length < n * 4) {
    for (const w of words) exclude.delete(w);
    pool = words;
  }
  const src = pool;
  const out: string[] = [];
  while (out.length < n) {
    const w = src[Math.floor(Math.random() * src.length)];
    if (!out.includes(w)) out.push(w);
  }
  return out;
}
