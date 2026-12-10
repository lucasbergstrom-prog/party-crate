import pitch from './pitch.js';
import cinema from './cinema.js';
import hive from './hive.js';
import relay from './relay.js';
import press from './press.js';

export const GAMES = [pitch, cinema, hive, relay, press];
export const gameById = (id) => GAMES.find((g) => g.id === id);
