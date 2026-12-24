import { arc, circle, dot, line, poly, rect } from "../engine/shapes.js";
import { icon } from "./types.js";

export const play = icon("play", [poly([[7, 4.5], [19.5, 12], [7, 19.5]], true)]);
export const pause = icon("pause", [rect(6.5, 5, 3.5, 14), rect(14, 5, 3.5, 14)]);
export const stop = icon("stop", [rect(6, 6, 12, 12, 1.5)]);
export const record = icon("record", [circle(12, 12, 8.5), circle(12, 12, 3.5)]);
export const skipForward = icon("skip-forward", [poly([[5, 5], [15, 12], [5, 19]], true), line(19, 5, 19, 19)]);
export const skipBack = icon("skip-back", [poly([[19, 5], [9, 12], [19, 19]], true), line(5, 5, 5, 19)]);
export const fastForward = icon("fast-forward", [poly([[3, 6], [11, 12], [3, 18]], true), poly([[12, 6], [20, 12], [12, 18]], true)]);
export const rewind = icon("rewind", [poly([[21, 6], [13, 12], [21, 18]], true), poly([[12, 6], [4, 12], [12, 18]], true)]);

const speaker = poly([[3, 9], [7, 9], [12, 4.5], [12, 19.5], [7, 15], [3, 15]], true);
export const volume = icon("volume", [speaker, arc(12, 12, 4, 4.5, -50, 50), arc(12, 12, 8, 8.5, -50, 50)]);
export const volumeOff = icon("volume-off", [speaker, line(15.5, 9, 21.5, 15), line(21.5, 9, 15.5, 15)]);

export const mic = icon("mic", [rect(9, 2.5, 6, 11.5, 3), arc(12, 11, 6.5, 6.5, 0, 180), line(12, 17.5, 12, 21.5), line(8.5, 21.5, 15.5, 21.5)]);
export const headphones = icon("headphones", [arc(12, 13, 8.5, 9, 180, 360), rect(3.5, 13, 4, 7, 1.5), rect(16.5, 13, 4, 7, 1.5)]);
export const video = icon("video", [rect(2.5, 6.5, 13, 11, 2), poly([[15.5, 10.5], [21.5, 7], [21.5, 17], [15.5, 13.5]])]);
export const film = icon("film", [rect(3.5, 3.5, 17, 17, 1.5), line(8, 3.5, 8, 20.5), line(16, 3.5, 16, 20.5), line(3.5, 12, 20.5, 12), line(3.5, 8, 8, 8), line(3.5, 16, 8, 16), line(16, 8, 20.5, 8), line(16, 16, 20.5, 16)]);
export const tv = icon("tv", [rect(2.5, 7, 19, 13, 2), poly([[7.5, 2.5], [12, 7], [16.5, 2.5]])]);
export const radio = icon("radio", [rect(3, 9, 18, 11.5, 2), line(6.5, 9, 17, 3.5), circle(8.5, 14.8, 2.8), line(14, 13, 18, 13), line(14, 16.5, 18, 16.5)]);
export const podcast = icon("podcast", [circle(12, 10, 2.5), arc(12, 10, 6, 6, 135, 405), arc(12, 10, 9, 9, 135, 405), line(12, 15, 12, 21.5)]);
export const shuffle = icon("shuffle", [
  "M3 6.5 L7 6.5 C12 6.5 12 17.5 17 17.5 L21 17.5",
  "M3 17.5 L7 17.5 C12 17.5 12 6.5 17 6.5 L21 6.5",
  poly([[18, 3.5], [21, 6.5], [18, 9.5]]),
  poly([[18, 14.5], [21, 17.5], [18, 20.5]]),
]);
export const repeat = icon("repeat", [
  "M4 12 L4 10 C4 7.8 5.8 6 8 6 L20 6",
  poly([[17, 3], [20, 6], [17, 9]]),
  "M20 12 L20 14 C20 16.2 18.2 18 16 18 L4 18",
  poly([[7, 15], [4, 18], [7, 21]]),
]);
export const disc = icon("disc", [circle(12, 12, 9), circle(12, 12, 2.5), dot(12, 12)]);
