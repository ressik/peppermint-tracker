import type { Photo } from './types';

export const funPostArt = [
  'Stringing a popcorn garland', 'Putting a star on the tree', 'Hanging outdoor lights',
  'Handing out candy canes', 'Painting an ornament', 'Playing with a toy train',
  'Ringing jingle bells', 'Stirring hot cocoa', 'Dancing with a nutcracker',
  'Photographing holiday lights', 'Decorating the tree', 'Wrapping a gift',
  'Baking cookies', 'Sledding', 'Building a snowman', 'Ice skating',
  'Sipping hot cocoa', 'Singing carols', 'Hanging stockings', 'Cutting paper snowflakes',
  'Building a gingerbread house', 'Making a snow angel', 'Shoveling snow',
  'Mailing a letter to Santa', 'Untangling Christmas lights', 'Making a wreath',
  'Riding in a sleigh', 'Roasting marshmallows', 'Holding a snow globe',
  'Reading a Christmas story', 'Carrying a Christmas tree', 'Building a snow fort',
  'Throwing a snowball', 'Playing piano', 'Knitting a scarf', 'Stamping holiday cards',
  'Arranging poinsettias', 'Pulling a wagon of gifts', 'Serving a pie', 'Tying a gift bow',
  'Filling a stocking', 'Decorating a bird feeder', 'Feeding a reindeer', 'Snowshoeing',
  'Delivering a gift', 'Conducting a bird choir', 'Frosting a Yule log',
  'Reading by the fire', 'Opening an Advent calendar', 'Stargazing',
].map((activity, index) => ({
  activity,
  src: `/fun-posts/peppermint-${String(index + 1).padStart(2, '0')}.webp`,
}));

export function cycleFunPostArt(photos: readonly Photo[]) {
  const images = new Map<string, string>();
  for (const photo of photos) {
    if (photo.hasImage || photo.isSteal || photo.isStartingPoint) continue;
    images.set(photo.id, funPostArt[images.size % funPostArt.length].src);
  }
  return images;
}
