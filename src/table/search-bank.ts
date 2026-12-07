/**
 * Item 173: the question bank for Search the Room, per scene (203 questions across 11 rooms, Dec 6; the secret passage is its own thing, owner). Drafted by Neon; every answer was
 * answered blind by Sol from the picture and kept only where both agreed, and every proof box was checked by Sol to
 * show the answer. The owner asked not to see these, so he can play.
 * box = [x, y, w, h] as fractions of the picture: the part that proves the answer (zoomed in after answering).
 */
export type SearchQuestion = { id: string; q: string; choices: string[]; answer: string; box: [number, number, number, number] };

export const searchBank: Record<string, SearchQuestion[]> = {
 "ballroom": [
  {
   "id": "ballroom-sconces",
   "q": "How many wall lights were lit?",
   "choices": [
    "4",
    "5",
    "6",
    "7"
   ],
   "answer": "6",
   "box": [
    0.01,
    0.24,
    0.97,
    0.18
   ]
  },
  {
   "id": "ballroom-piano-colour",
   "q": "What colour was the grand piano?",
   "choices": [
    "White",
    "Brown",
    "Gold",
    "Black"
   ],
   "answer": "Black",
   "box": [
    0.12,
    0.37,
    0.22,
    0.4
   ]
  },
  {
   "id": "ballroom-piano-lid",
   "q": "Was the piano lid open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.17,
    0.37,
    0.17,
    0.2
   ]
  },
  {
   "id": "ballroom-piano-bench",
   "q": "Was there a bench in front of the piano?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.1,
    0.64,
    0.12,
    0.15
   ]
  },
  {
   "id": "ballroom-sofa-colour",
   "q": "What colour was the sofa?",
   "choices": [
    "Blue",
    "Purple",
    "Gold",
    "Red"
   ],
   "answer": "Gold",
   "box": [
    0.4,
    0.48,
    0.2,
    0.18
   ]
  },
  {
   "id": "ballroom-above-sofa",
   "q": "What was hanging on the wall above the sofa?",
   "choices": [
    "A painting",
    "A shield",
    "A mirror",
    "A clock"
   ],
   "answer": "A clock",
   "box": [
    0.44,
    0.07,
    0.14,
    0.2
   ]
  },
  {
   "id": "ballroom-clock-colour",
   "q": "What colour was the clock frame?",
   "choices": [
    "Silver",
    "Black",
    "Gold",
    "Copper"
   ],
   "answer": "Gold",
   "box": [
    0.44,
    0.07,
    0.14,
    0.2
   ]
  },
  {
   "id": "ballroom-vases-count",
   "q": "How many vases of flowers were in the room?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.32,
    0.39,
    0.36,
    0.27
   ]
  },
  {
   "id": "ballroom-flowers-colour",
   "q": "What colour were the flowers in the vases?",
   "choices": [
    "Red",
    "Purple",
    "Gold",
    "White"
   ],
   "answer": "White",
   "box": [
    0.32,
    0.39,
    0.36,
    0.15
   ]
  },
  {
   "id": "ballroom-vases-colour",
   "q": "What colour were the flower vases?",
   "choices": [
    "Silver",
    "Black",
    "White",
    "Gold"
   ],
   "answer": "Gold",
   "box": [
    0.32,
    0.46,
    0.36,
    0.2
   ]
  },
  {
   "id": "ballroom-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Blue",
    "Red",
    "Purple",
    "Green"
   ],
   "answer": "Purple",
   "box": [
    0.03,
    0.01,
    0.21,
    0.72
   ]
  },
  {
   "id": "ballroom-windows",
   "q": "Were the windows open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.04,
    0.1,
    0.19,
    0.62
   ]
  },
  {
   "id": "ballroom-table-item",
   "q": "What was on the small round table in the foreground?",
   "choices": [
    "A vase",
    "Candles",
    "Books",
    "Teacups"
   ],
   "answer": "Books",
   "box": [
    0.77,
    0.69,
    0.21,
    0.3
   ]
  },
  {
   "id": "ballroom-books-count",
   "q": "How many books were stacked on the small round table?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.8,
    0.69,
    0.16,
    0.19
   ]
  },
  {
   "id": "ballroom-books-colour",
   "q": "What colour were the books on the small round table?",
   "choices": [
    "Brown",
    "Blue",
    "Red",
    "Green"
   ],
   "answer": "Brown",
   "box": [
    0.8,
    0.69,
    0.16,
    0.19
   ]
  },
  {
   "id": "ballroom-floor",
   "q": "Was the floor checkered?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.05,
    0.63,
    0.9,
    0.36
   ]
  },
  {
   "id": "ballroom-chandelier",
   "q": "Was there a chandelier hanging from the ceiling?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-rug",
   "q": "Was there a rug on the floor?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-paintings",
   "q": "Were there any paintings hanging on the walls?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "billiard-room": [
  {
   "id": "billiard-lamps-count",
   "q": "How many hanging lamps were above the billiard table?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.38,
    0.0,
    0.23,
    0.27
   ]
  },
  {
   "id": "billiard-lamps-colour",
   "q": "What colour were the hanging lamp shades?",
   "choices": [
    "Gold",
    "White",
    "Green",
    "Red"
   ],
   "answer": "Green",
   "box": [
    0.38,
    0.11,
    0.23,
    0.16
   ]
  },
  {
   "id": "billiard-lamps-lit",
   "q": "Were the lamps above the billiard table lit?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.38,
    0.11,
    0.23,
    0.16
   ]
  },
  {
   "id": "billiard-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Purple",
    "Red",
    "Blue",
    "Green"
   ],
   "answer": "Green",
   "box": [
    0.15,
    0.06,
    0.25,
    0.6
   ]
  },
  {
   "id": "billiard-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.2,
    0.14,
    0.16,
    0.36
   ]
  },
  {
   "id": "billiard-felt-colour",
   "q": "What colour was the cloth on the billiard table?",
   "choices": [
    "Gold",
    "Blue",
    "Red",
    "Green"
   ],
   "answer": "Green",
   "box": [
    0.26,
    0.47,
    0.47,
    0.14
   ]
  },
  {
   "id": "billiard-rack",
   "q": "Was there a wooden triangle of balls on the billiard table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.53,
    0.48,
    0.12,
    0.12
   ]
  },
  {
   "id": "billiard-cues-count",
   "q": "How many billiard cues were in the wall rack?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "4",
   "box": [
    0.59,
    0.18,
    0.12,
    0.33
   ]
  },
  {
   "id": "billiard-paintings-count",
   "q": "How many paintings were hanging on the wall?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.48,
    0.19,
    0.38,
    0.21
   ]
  },
  {
   "id": "billiard-paintings-subject",
   "q": "What did the paintings on the wall show?",
   "choices": [
    "Ships",
    "Portraits",
    "Landscapes",
    "Flowers"
   ],
   "answer": "Landscapes",
   "box": [
    0.48,
    0.19,
    0.38,
    0.21
   ]
  },
  {
   "id": "billiard-clock",
   "q": "Was there a clock in the room?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.88,
    0.17,
    0.12,
    0.16
   ]
  },
  {
   "id": "billiard-armchair-colour",
   "q": "What colour was the armchair?",
   "choices": [
    "Green",
    "Black",
    "Red",
    "Brown"
   ],
   "answer": "Brown",
   "box": [
    0.78,
    0.51,
    0.22,
    0.35
   ]
  },
  {
   "id": "billiard-armchair-item",
   "q": "What was resting on the armchair?",
   "choices": [
    "A hat",
    "A book",
    "A cushion",
    "A coat"
   ],
   "answer": "A hat",
   "box": [
    0.84,
    0.58,
    0.12,
    0.12
   ]
  },
  {
   "id": "billiard-drawer",
   "q": "Was the drawer in the wooden cabinet open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.04,
    0.51,
    0.16,
    0.12
   ]
  },
  {
   "id": "billiard-rug",
   "q": "Was there a rug under the billiard table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.13,
    0.63,
    0.74,
    0.37
   ]
  },
  {
   "id": "billiard-fireplace",
   "q": "Was there a fireplace in the room?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "billiard-candles",
   "q": "Were there any candles in the room?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "billiard-plants",
   "q": "Were there any potted plants in the room?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "conservatory": [
  {
   "id": "conservatory-lanterns-count",
   "q": "How many lanterns were lit in the conservatory?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.11,
    0.03,
    0.69,
    0.59
   ]
  },
  {
   "id": "conservatory-hanging-lanterns",
   "q": "How many lanterns were hanging from the glass roof?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "1",
   "box": [
    0.44,
    0.03,
    0.12,
    0.22
   ]
  },
  {
   "id": "conservatory-door",
   "q": "Was the glass door open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.8,
    0.09,
    0.13,
    0.65
   ]
  },
  {
   "id": "conservatory-bench-colour",
   "q": "What colour was the cushioned bench?",
   "choices": [
    "Purple",
    "Teal",
    "Gold",
    "Red"
   ],
   "answer": "Teal",
   "box": [
    0.51,
    0.49,
    0.24,
    0.28
   ]
  },
  {
   "id": "conservatory-teacups-count",
   "q": "How many teacups were on the small table?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.6,
    0.59,
    0.15,
    0.12
   ]
  },
  {
   "id": "conservatory-teacups-colour",
   "q": "What colour were the teacups on the small table?",
   "choices": [
    "Blue",
    "Green",
    "Gold",
    "White"
   ],
   "answer": "White",
   "box": [
    0.6,
    0.59,
    0.15,
    0.12
   ]
  },
  {
   "id": "conservatory-notebook",
   "q": "Was the notebook on the small table open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.62,
    0.6,
    0.12,
    0.12
   ]
  },
  {
   "id": "conservatory-teapot",
   "q": "Was there a teapot on the small table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "conservatory-books-count",
   "q": "How many books were stacked on the floor?",
   "choices": [
    "3",
    "4",
    "5",
    "6"
   ],
   "answer": "5",
   "box": [
    0.27,
    0.74,
    0.13,
    0.2
   ]
  },
  {
   "id": "conservatory-books-where",
   "q": "Where was the stack of books?",
   "choices": [
    "On the bench",
    "On the stone ledge",
    "On the floor",
    "On the small table"
   ],
   "answer": "On the floor",
   "box": [
    0.27,
    0.74,
    0.13,
    0.2
   ]
  },
  {
   "id": "conservatory-rug-shape",
   "q": "What shape was the rug on the floor?",
   "choices": [
    "Triangular",
    "Rectangular",
    "Square",
    "Round"
   ],
   "answer": "Round",
   "box": [
    0.34,
    0.73,
    0.35,
    0.23
   ]
  },
  {
   "id": "conservatory-cabinet-colour",
   "q": "What colour was the wooden cabinet?",
   "choices": [
    "Green",
    "Brown",
    "White",
    "Blue"
   ],
   "answer": "Green",
   "box": [
    0.2,
    0.42,
    0.18,
    0.34
   ]
  },
  {
   "id": "conservatory-cabinet-door",
   "q": "Was the right door of the green cabinet open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.25,
    0.55,
    0.12,
    0.2
   ]
  },
  {
   "id": "conservatory-cabinet-contents",
   "q": "What was stored on the shelves of the green cabinet?",
   "choices": [
    "Clay flowerpots",
    "Teacups",
    "Books",
    "Candles"
   ],
   "answer": "Clay flowerpots",
   "box": [
    0.22,
    0.48,
    0.15,
    0.24
   ]
  },
  {
   "id": "conservatory-moon",
   "q": "Was the moon visible through the glass roof?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.53,
    0.04,
    0.12,
    0.14
   ]
  },
  {
   "id": "conservatory-clock",
   "q": "Was there a clock in the conservatory?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "conservatory-curtains",
   "q": "Were there any curtains in the conservatory?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "conservatory-fountain",
   "q": "Was there a fountain in the conservatory?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "dining-room": [
  {
   "id": "dining-candles-count",
   "q": "How many candles were lit on the table?",
   "choices": [
    "3",
    "4",
    "5",
    "6"
   ],
   "answer": "5",
   "box": [
    0.46,
    0.35,
    0.12,
    0.24
   ]
  },
  {
   "id": "dining-candelabra-colour",
   "q": "What colour was the candelabra?",
   "choices": [
    "Gold",
    "Copper",
    "Black",
    "Silver"
   ],
   "answer": "Gold",
   "box": [
    0.46,
    0.38,
    0.12,
    0.21
   ]
  },
  {
   "id": "dining-chairs-colour",
   "q": "What colour were the dining chairs?",
   "choices": [
    "Red",
    "Gold",
    "Green",
    "Blue"
   ],
   "answer": "Blue",
   "box": [
    0.18,
    0.46,
    0.62,
    0.48
   ]
  },
  {
   "id": "dining-silverware",
   "q": "Was there silverware on the table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.3,
    0.52,
    0.44,
    0.12
   ]
  },
  {
   "id": "dining-glasses",
   "q": "Were there drinking glasses on the table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-runner",
   "q": "Was there a cloth runner on the table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.27,
    0.52,
    0.48,
    0.21
   ]
  },
  {
   "id": "dining-plates-colour",
   "q": "What colour were the plates on the table?",
   "choices": [
    "Gold",
    "Green",
    "White",
    "Blue"
   ],
   "answer": "White",
   "box": [
    0.3,
    0.52,
    0.44,
    0.12
   ]
  },
  {
   "id": "dining-vases-count",
   "q": "How many vases were on the sideboard?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.07,
    0.33,
    0.24,
    0.15
   ]
  },
  {
   "id": "dining-vases-colour",
   "q": "What colour were the vases on the sideboard?",
   "choices": [
    "White",
    "Silver",
    "Gold",
    "Blue"
   ],
   "answer": "Silver",
   "box": [
    0.07,
    0.33,
    0.24,
    0.15
   ]
  },
  {
   "id": "dining-vases-empty",
   "q": "Were the vases on the sideboard empty?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.07,
    0.33,
    0.24,
    0.15
   ]
  },
  {
   "id": "dining-paintings-count",
   "q": "How many paintings were hanging on the wall?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.12,
    0.14,
    0.48,
    0.26
   ]
  },
  {
   "id": "dining-middle-painting",
   "q": "What was pictured in the middle painting?",
   "choices": [
    "A portrait",
    "A ship",
    "Fruit",
    "A landscape"
   ],
   "answer": "Fruit",
   "box": [
    0.31,
    0.17,
    0.15,
    0.21
   ]
  },
  {
   "id": "dining-frames-colour",
   "q": "What colour were the picture frames?",
   "choices": [
    "White",
    "Silver",
    "Black",
    "Gold"
   ],
   "answer": "Gold",
   "box": [
    0.12,
    0.14,
    0.48,
    0.26
   ]
  },
  {
   "id": "dining-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.8,
    0.22,
    0.14,
    0.32
   ]
  },
  {
   "id": "dining-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Red",
    "Green",
    "Purple",
    "Blue"
   ],
   "answer": "Purple",
   "box": [
    0.75,
    0.05,
    0.23,
    0.64
   ]
  },
  {
   "id": "dining-chandelier",
   "q": "Was there a chandelier hanging above the table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-rug",
   "q": "Was there a rug under the dining table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-clock",
   "q": "Was there a clock in the room?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-food",
   "q": "Was there any food on the table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "fountain": [
  {
   "id": "fountain-water",
   "q": "Was water running in the fountain?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.4,
    0.28,
    0.22,
    0.54
   ]
  },
  {
   "id": "fountain-rim-item",
   "q": "What was resting on the rim of the fountain?",
   "choices": [
    "Candles",
    "A hat",
    "Books",
    "Teacups"
   ],
   "answer": "Books",
   "box": [
    0.34,
    0.73,
    0.12,
    0.12
   ]
  },
  {
   "id": "fountain-books-count",
   "q": "How many books were stacked on the rim of the fountain?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.34,
    0.73,
    0.12,
    0.12
   ]
  },
  {
   "id": "fountain-top-book-colour",
   "q": "What colour was the top book on the fountain rim?",
   "choices": [
    "Red",
    "Blue",
    "Black",
    "White"
   ],
   "answer": "Red",
   "box": [
    0.34,
    0.73,
    0.12,
    0.12
   ]
  },
  {
   "id": "fountain-bench",
   "q": "Was there a cushioned bench in the courtyard?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.78,
    0.61,
    0.14,
    0.19
   ]
  },
  {
   "id": "fountain-bench-colour",
   "q": "What colour was the cushion on the bench?",
   "choices": [
    "Green",
    "Blue",
    "Gold",
    "Red"
   ],
   "answer": "Blue",
   "box": [
    0.78,
    0.61,
    0.14,
    0.19
   ]
  },
  {
   "id": "fountain-bushes-count",
   "q": "How many round bushes in square stone planters were in the courtyard?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.08,
    0.5,
    0.73,
    0.3
   ]
  },
  {
   "id": "fountain-cabinet",
   "q": "Was there a wooden cabinet in the courtyard?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.15,
    0.52,
    0.16,
    0.23
   ]
  },
  {
   "id": "fountain-cabinet-doors",
   "q": "Were the doors of the wooden cabinet open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.15,
    0.52,
    0.16,
    0.23
   ]
  },
  {
   "id": "fountain-lanterns-lit",
   "q": "Were the courtyard lanterns lit?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.01,
    0.4,
    0.98,
    0.27
   ]
  },
  {
   "id": "fountain-mansion-windows",
   "q": "Were the windows of the mansion lit from inside?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.45,
    0.18,
    0.45,
    0.36
   ]
  },
  {
   "id": "fountain-mansion-colour",
   "q": "What colour were the brick walls of the mansion?",
   "choices": [
    "Red",
    "Blue",
    "Black",
    "White"
   ],
   "answer": "Red",
   "box": [
    0.45,
    0.05,
    0.49,
    0.5
   ]
  },
  {
   "id": "fountain-ground",
   "q": "What was the courtyard ground made of?",
   "choices": [
    "Cobblestones",
    "Grass",
    "Wooden boards",
    "Sand"
   ],
   "answer": "Cobblestones",
   "box": [
    0.09,
    0.64,
    0.82,
    0.36
   ]
  },
  {
   "id": "fountain-hedge",
   "q": "Was there a tall green hedge behind the courtyard wall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.0,
    0.39,
    0.45,
    0.16
   ]
  },
  {
   "id": "fountain-moon",
   "q": "Was the moon visible in the sky?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "fountain-clock",
   "q": "Was there a clock on the front of the mansion?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "fountain-table",
   "q": "Was there a table in the courtyard?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "fountain-hat",
   "q": "Was there a hat on the bench?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "hall": [
  {
   "id": "hall-lanterns",
   "q": "How many wall lanterns were lit?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.38,
    0.28,
    0.27,
    0.16
   ]
  },
  {
   "id": "hall-door",
   "q": "Was the front door open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.44,
    0.23,
    0.14,
    0.46
   ]
  },
  {
   "id": "hall-knocker",
   "q": "Was there a knocker on the front door?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.45,
    0.32,
    0.12,
    0.14
   ]
  },
  {
   "id": "hall-windows-count",
   "q": "How many narrow windows were beside the front door?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.33,
    0.25,
    0.36,
    0.33
   ]
  },
  {
   "id": "hall-curtains",
   "q": "Were there curtains on the windows?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-paintings-count",
   "q": "How many paintings were hanging on the wall?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.04,
    0.07,
    0.26,
    0.4
   ]
  },
  {
   "id": "hall-ship-painting",
   "q": "What was pictured in the painting nearer the front door?",
   "choices": [
    "A portrait",
    "A horse",
    "A sailing ship",
    "Flowers"
   ],
   "answer": "A sailing ship",
   "box": [
    0.2,
    0.21,
    0.12,
    0.26
   ]
  },
  {
   "id": "hall-drawer",
   "q": "Was the drawer in the side table open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.2,
    0.6,
    0.15,
    0.13
   ]
  },
  {
   "id": "hall-table-item",
   "q": "What was standing on the side table?",
   "choices": [
    "A lamp",
    "Candles",
    "A vase",
    "Books"
   ],
   "answer": "A vase",
   "box": [
    0.16,
    0.46,
    0.12,
    0.16
   ]
  },
  {
   "id": "hall-vases-count",
   "q": "How many vases were in the hall?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "1",
   "box": [
    0.16,
    0.46,
    0.12,
    0.16
   ]
  },
  {
   "id": "hall-clock",
   "q": "Was there a clock in the hall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.76,
    0.24,
    0.12,
    0.61
   ]
  },
  {
   "id": "hall-stairs",
   "q": "Was there a staircase in the hall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.62,
    0.0,
    0.38,
    0.79
   ]
  },
  {
   "id": "hall-bench-colour",
   "q": "What colour was the cushion on the bench?",
   "choices": [
    "Blue",
    "Green",
    "Gold",
    "Red"
   ],
   "answer": "Red",
   "box": [
    0.81,
    0.71,
    0.19,
    0.28
   ]
  },
  {
   "id": "hall-bench-item",
   "q": "What was resting on the bench?",
   "choices": [
    "A coat",
    "A hat",
    "Books",
    "A lantern"
   ],
   "answer": "A hat",
   "box": [
    0.84,
    0.68,
    0.12,
    0.12
   ]
  },
  {
   "id": "hall-rug",
   "q": "Was there a rug on the floor?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.35,
    0.7,
    0.31,
    0.3
   ]
  },
  {
   "id": "hall-chandelier",
   "q": "Was there a chandelier hanging from the ceiling?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-mirror",
   "q": "Was there a mirror hanging on the wall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-plants",
   "q": "Were there any plants in the hall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "kitchen": [
  {
   "id": "kitchen-pans-colour",
   "q": "What colour were the pans hanging above the stove?",
   "choices": [
    "Copper",
    "Silver",
    "Black",
    "White"
   ],
   "answer": "Copper",
   "box": [
    0.19,
    0.08,
    0.28,
    0.22
   ]
  },
  {
   "id": "kitchen-lamps-count",
   "q": "How many lamps were hanging from the ceiling?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.42,
    0.0,
    0.26,
    0.25
   ]
  },
  {
   "id": "kitchen-lamps-colour",
   "q": "What colour were the hanging lamp shades?",
   "choices": [
    "Green",
    "Gold",
    "Black",
    "White"
   ],
   "answer": "Gold",
   "box": [
    0.42,
    0.09,
    0.26,
    0.16
   ]
  },
  {
   "id": "kitchen-stove-fire",
   "q": "Was there a fire burning in the stove?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.19,
    0.56,
    0.12,
    0.15
   ]
  },
  {
   "id": "kitchen-stove-colour",
   "q": "What colour was the iron stove?",
   "choices": [
    "Red",
    "White",
    "Green",
    "Black"
   ],
   "answer": "Black",
   "box": [
    0.18,
    0.32,
    0.29,
    0.45
   ]
  },
  {
   "id": "kitchen-teacups-count",
   "q": "How many teacups were on the wooden table?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.49,
    0.57,
    0.19,
    0.12
   ]
  },
  {
   "id": "kitchen-teacups-colour",
   "q": "What colour were the teacups on the table?",
   "choices": [
    "Gold",
    "Blue",
    "White",
    "Green"
   ],
   "answer": "White",
   "box": [
    0.49,
    0.57,
    0.19,
    0.12
   ]
  },
  {
   "id": "kitchen-books-count",
   "q": "How many books were stacked on the wooden table?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.37,
    0.58,
    0.12,
    0.12
   ]
  },
  {
   "id": "kitchen-top-book-colour",
   "q": "What colour was the top book on the wooden table?",
   "choices": [
    "Blue",
    "Red",
    "Green",
    "Black"
   ],
   "answer": "Green",
   "box": [
    0.37,
    0.58,
    0.12,
    0.12
   ]
  },
  {
   "id": "kitchen-clock",
   "q": "Was there a clock on the wall?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.5,
    0.16,
    0.12,
    0.14
   ]
  },
  {
   "id": "kitchen-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.65,
    0.1,
    0.2,
    0.36
   ]
  },
  {
   "id": "kitchen-curtains",
   "q": "Were there curtains on the window?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-sink-colour",
   "q": "What colour was the kitchen sink?",
   "choices": [
    "Copper",
    "Black",
    "Silver",
    "White"
   ],
   "answer": "White",
   "box": [
    0.64,
    0.49,
    0.13,
    0.13
   ]
  },
  {
   "id": "kitchen-cabinets-colour",
   "q": "What colour were the cabinets under the sink?",
   "choices": [
    "Black",
    "Green",
    "Red",
    "Blue"
   ],
   "answer": "Green",
   "box": [
    0.49,
    0.51,
    0.33,
    0.29
   ]
  },
  {
   "id": "kitchen-drawer",
   "q": "Was the drawer in the right cupboard open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.78,
    0.58,
    0.22,
    0.19
   ]
  },
  {
   "id": "kitchen-drawer-contents",
   "q": "What was inside the open drawer?",
   "choices": [
    "Books",
    "Silverware",
    "Pots",
    "Candles"
   ],
   "answer": "Silverware",
   "box": [
    0.78,
    0.58,
    0.22,
    0.19
   ]
  },
  {
   "id": "kitchen-floor",
   "q": "Was the kitchen floor checkered?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.04,
    0.72,
    0.92,
    0.28
   ]
  },
  {
   "id": "kitchen-rug",
   "q": "Was there a rug on the floor?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-teapot",
   "q": "Was there a teapot on the wooden table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "library": [
  {
   "id": "library-lamps-count",
   "q": "How many lamps were lit in the library?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.02,
    0.22,
    0.95,
    0.63
   ]
  },
  {
   "id": "library-armchair-colour",
   "q": "What colour was the armchair?",
   "choices": [
    "Blue",
    "Purple",
    "Green",
    "Red"
   ],
   "answer": "Purple",
   "box": [
    0.63,
    0.43,
    0.25,
    0.51
   ]
  },
  {
   "id": "library-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Blue",
    "Green",
    "Gold",
    "Purple"
   ],
   "answer": "Purple",
   "box": [
    0.61,
    0.0,
    0.35,
    0.72
   ]
  },
  {
   "id": "library-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.67,
    0.0,
    0.2,
    0.48
   ]
  },
  {
   "id": "library-ladder",
   "q": "Was there a ladder leaning against the bookshelves?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.28,
    0.14,
    0.13,
    0.55
   ]
  },
  {
   "id": "library-globe",
   "q": "Was there a globe in the library?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.12,
    0.46,
    0.14,
    0.34
   ]
  },
  {
   "id": "library-clock",
   "q": "Was there a clock in the library?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.53,
    0.39,
    0.12,
    0.14
   ]
  },
  {
   "id": "library-clock-colour",
   "q": "What colour was the clock?",
   "choices": [
    "Black",
    "Silver",
    "Gold",
    "White"
   ],
   "answer": "Gold",
   "box": [
    0.53,
    0.39,
    0.12,
    0.14
   ]
  },
  {
   "id": "library-book-stacks-count",
   "q": "How many stacks of books were sitting on the rug?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.29,
    0.68,
    0.22,
    0.23
   ]
  },
  {
   "id": "library-rug-item",
   "q": "What was sitting in the middle of the rug?",
   "choices": [
    "A lantern",
    "Stacks of books",
    "A coffee table",
    "Candles"
   ],
   "answer": "Stacks of books",
   "box": [
    0.29,
    0.68,
    0.22,
    0.23
   ]
  },
  {
   "id": "library-notebook",
   "q": "Was the notebook on the small table open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.77,
    0.73,
    0.14,
    0.12
   ]
  },
  {
   "id": "library-pencil",
   "q": "Was there a pencil beside the notebook on the small table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.84,
    0.76,
    0.12,
    0.12
   ]
  },
  {
   "id": "library-teacup",
   "q": "Was there a teacup on the small table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "library-fireplace",
   "q": "Was there a fireplace in the library?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "library-paintings",
   "q": "Were there any paintings hanging on the walls?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "library-candles",
   "q": "Were there any candles in the library?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "library-plants",
   "q": "Were there any plants in the library?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "library-hat",
   "q": "Was there a hat on the armchair?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "lounge": [
  {
   "id": "lounge-lamps-count",
   "q": "How many lamps were lit in the lounge?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0.03,
    0.23,
    0.85,
    0.58
   ]
  },
  {
   "id": "lounge-fire",
   "q": "Was there a fire burning in the fireplace?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.19,
    0.48,
    0.14,
    0.24
   ]
  },
  {
   "id": "lounge-clock",
   "q": "Was there a clock on the mantelpiece?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.2,
    0.27,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-clock-colour",
   "q": "What colour was the mantel clock?",
   "choices": [
    "Black",
    "Silver",
    "White",
    "Gold"
   ],
   "answer": "Gold",
   "box": [
    0.2,
    0.27,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-above-fireplace",
   "q": "What was hanging above the fireplace?",
   "choices": [
    "A shield",
    "A mirror",
    "A tapestry",
    "A painting"
   ],
   "answer": "A painting",
   "box": [
    0.15,
    0.02,
    0.2,
    0.3
   ]
  },
  {
   "id": "lounge-painting-moon",
   "q": "Was there a moon in the painting above the fireplace?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.22,
    0.06,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-sofa-colour",
   "q": "What colour was the sofa?",
   "choices": [
    "Red",
    "Brown",
    "Blue",
    "Green"
   ],
   "answer": "Green",
   "box": [
    0.49,
    0.48,
    0.33,
    0.31
   ]
  },
  {
   "id": "lounge-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Purple",
    "Gold",
    "Red",
    "Green"
   ],
   "answer": "Purple",
   "box": [
    0.58,
    0.04,
    0.28,
    0.54
   ]
  },
  {
   "id": "lounge-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.62,
    0.09,
    0.2,
    0.4
   ]
  },
  {
   "id": "lounge-books-count",
   "q": "How many books were stacked on the coffee table?",
   "choices": [
    "3",
    "4",
    "5",
    "6"
   ],
   "answer": "4",
   "box": [
    0.39,
    0.6,
    0.12,
    0.13
   ]
  },
  {
   "id": "lounge-top-book-colour",
   "q": "What colour was the top book on the coffee table?",
   "choices": [
    "Red",
    "Blue",
    "Black",
    "Green"
   ],
   "answer": "Red",
   "box": [
    0.39,
    0.6,
    0.12,
    0.13
   ]
  },
  {
   "id": "lounge-pipe",
   "q": "Was there a smoking pipe on the coffee table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.46,
    0.66,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-teacups-count",
   "q": "How many teacups were on the tray on the coffee table?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.54,
    0.68,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-teacups-colour",
   "q": "What colour were the teacups on the tray?",
   "choices": [
    "Red",
    "White",
    "Green",
    "Blue"
   ],
   "answer": "White",
   "box": [
    0.54,
    0.68,
    0.12,
    0.12
   ]
  },
  {
   "id": "lounge-teapot",
   "q": "Was there a teapot on the coffee table?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-rug-shape",
   "q": "What shape was the rug on the floor?",
   "choices": [
    "Round",
    "Triangular",
    "Square",
    "Rectangular"
   ],
   "answer": "Round",
   "box": [
    0.21,
    0.72,
    0.63,
    0.28
   ]
  },
  {
   "id": "lounge-candles",
   "q": "Were there any candles in the lounge?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-plants",
   "q": "Were there any plants in the lounge?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-hat",
   "q": "Was there a hat on the sofa?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "study": [
  {
   "id": "study-chair-colour",
   "q": "What colour was the leather chair behind the desk?",
   "choices": [
    "Green",
    "Brown",
    "Red",
    "Black"
   ],
   "answer": "Green",
   "box": [
    0.22,
    0.35,
    0.18,
    0.16
   ]
  },
  {
   "id": "study-paintings-count",
   "q": "How many paintings were hanging on the wall?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "1",
   "box": [
    0.16,
    0.05,
    0.21,
    0.3
   ]
  },
  {
   "id": "study-painting-subject",
   "q": "What did the painting on the wall show?",
   "choices": [
    "A portrait",
    "Flowers",
    "A ship",
    "A landscape"
   ],
   "answer": "A landscape",
   "box": [
    0.16,
    0.05,
    0.21,
    0.3
   ]
  },
  {
   "id": "study-clock",
   "q": "Was there a clock in the study?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.49,
    0.13,
    0.12,
    0.2
   ]
  },
  {
   "id": "study-clock-colour",
   "q": "What colour was the clock on the wall shelf?",
   "choices": [
    "Silver",
    "White",
    "Black",
    "Gold"
   ],
   "answer": "Gold",
   "box": [
    0.49,
    0.13,
    0.12,
    0.2
   ]
  },
  {
   "id": "study-curtains-colour",
   "q": "What colour were the curtains?",
   "choices": [
    "Blue",
    "Purple",
    "Red",
    "Green"
   ],
   "answer": "Purple",
   "box": [
    0.63,
    0.0,
    0.28,
    0.7
   ]
  },
  {
   "id": "study-window",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.72,
    0.04,
    0.12,
    0.45
   ]
  },
  {
   "id": "study-desk-pad-colour",
   "q": "What colour was the writing pad on top of the desk?",
   "choices": [
    "Green",
    "Black",
    "Brown",
    "Purple"
   ],
   "answer": "Purple",
   "box": [
    0.2,
    0.46,
    0.37,
    0.12
   ]
  },
  {
   "id": "study-lamp-colour",
   "q": "What colour was the desk lamp?",
   "choices": [
    "White",
    "Black",
    "Gold",
    "Green"
   ],
   "answer": "Gold",
   "box": [
    0.46,
    0.31,
    0.12,
    0.18
   ]
  },
  {
   "id": "study-magnifying-glass",
   "q": "Was there a magnifying glass on the desk?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.26,
    0.47,
    0.12,
    0.12
   ]
  },
  {
   "id": "study-papers-count",
   "q": "How many sheets of paper were lying on the desk?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.35,
    0.45,
    0.13,
    0.12
   ]
  },
  {
   "id": "study-drawer",
   "q": "Was the desk drawer open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.53,
    0.55,
    0.15,
    0.13
   ]
  },
  {
   "id": "study-drawer-empty",
   "q": "Was the open desk drawer empty?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.53,
    0.55,
    0.15,
    0.13
   ]
  },
  {
   "id": "study-top-book-colour",
   "q": "What colour was the top book in the stack on the floor?",
   "choices": [
    "Red",
    "Gold",
    "Green",
    "Blue"
   ],
   "answer": "Green",
   "box": [
    0.14,
    0.72,
    0.12,
    0.24
   ]
  },
  {
   "id": "study-rug-colour",
   "q": "What colour was the rug on the floor?",
   "choices": [
    "Red",
    "Blue",
    "Black",
    "Green"
   ],
   "answer": "Red",
   "box": [
    0.4,
    0.8,
    0.47,
    0.2
   ]
  },
  {
   "id": "study-fireplace",
   "q": "Was there a fireplace in the study?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "study-globe",
   "q": "Was there a globe in the study?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "study-bookshelves",
   "q": "Were there any bookshelves in the study?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "rose-garden": [
  {
   "id": "rose-garden-lanterns-count",
   "q": "How many lanterns were lit in the garden?",
   "choices": [
    "2",
    "3",
    "4",
    "5"
   ],
   "answer": "4",
   "box": [
    0.01,
    0.12,
    0.98,
    0.77
   ]
  },
  {
   "id": "rose-garden-benches-count",
   "q": "How many benches were in the garden?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.17,
    0.51,
    0.7,
    0.31
   ]
  },
  {
   "id": "rose-garden-bench-item",
   "q": "What was resting on the right bench?",
   "choices": [
    "A hat",
    "A book",
    "A lantern",
    "A teacup"
   ],
   "answer": "A book",
   "box": [
    0.7,
    0.59,
    0.12,
    0.12
   ]
  },
  {
   "id": "rose-garden-book-colour",
   "q": "What colour was the book on the bench?",
   "choices": [
    "Green",
    "Black",
    "Red",
    "Blue"
   ],
   "answer": "Red",
   "box": [
    0.7,
    0.59,
    0.12,
    0.12
   ]
  },
  {
   "id": "rose-garden-statues-count",
   "q": "How many stone statues were in the garden?",
   "choices": [
    "1",
    "2",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0.38,
    0.43,
    0.27,
    0.21
   ]
  },
  {
   "id": "rose-garden-statues-animal",
   "q": "What animal did the stone statues show?",
   "choices": [
    "Owls",
    "Dogs",
    "Horses",
    "Lions"
   ],
   "answer": "Lions",
   "box": [
    0.38,
    0.43,
    0.27,
    0.21
   ]
  },
  {
   "id": "rose-garden-center-item",
   "q": "What was standing in the middle of the stone patio?",
   "choices": [
    "A birdbath",
    "A sundial",
    "A wooden table",
    "A flowerpot"
   ],
   "answer": "A birdbath",
   "box": [
    0.45,
    0.53,
    0.13,
    0.25
   ]
  },
  {
   "id": "rose-garden-birdbath-water",
   "q": "Was there water in the birdbath?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.45,
    0.52,
    0.13,
    0.12
   ]
  },
  {
   "id": "rose-garden-gate",
   "q": "Was the iron garden gate open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0.45,
    0.21,
    0.12,
    0.3
   ]
  },
  {
   "id": "rose-garden-gate-colour",
   "q": "What colour was the iron garden gate?",
   "choices": [
    "Gold",
    "Black",
    "White",
    "Green"
   ],
   "answer": "Black",
   "box": [
    0.45,
    0.21,
    0.12,
    0.3
   ]
  },
  {
   "id": "rose-garden-window",
   "q": "Was the window on the left brick wall open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.07,
    0.03,
    0.12,
    0.26
   ]
  },
  {
   "id": "rose-garden-window-lit",
   "q": "Was the open window lit from inside?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.07,
    0.03,
    0.12,
    0.26
   ]
  },
  {
   "id": "rose-garden-cabinet-colour",
   "q": "What colour was the garden cabinet on the left?",
   "choices": [
    "Blue",
    "Red",
    "Green",
    "White"
   ],
   "answer": "Green",
   "box": [
    0.06,
    0.29,
    0.18,
    0.33
   ]
  },
  {
   "id": "rose-garden-cabinet-door",
   "q": "Was the right door of the green cabinet open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0.12,
    0.34,
    0.13,
    0.26
   ]
  },
  {
   "id": "rose-garden-cabinet-contents",
   "q": "What was stored on the shelves of the green cabinet?",
   "choices": [
    "Lanterns",
    "Books",
    "Teacups",
    "Clay flowerpots"
   ],
   "answer": "Clay flowerpots",
   "box": [
    0.12,
    0.35,
    0.12,
    0.24
   ]
  },
  {
   "id": "rose-garden-arch-roses",
   "q": "Were roses climbing over the brick archway?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "Yes",
   "box": [
    0.39,
    0.07,
    0.24,
    0.4
   ]
  },
  {
   "id": "rose-garden-moon",
   "q": "Was the moon visible in the sky?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "rose-garden-table",
   "q": "Was there a table in the garden?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "rose-garden-hat",
   "q": "Was there a hat on either bench?",
   "choices": [
    "Yes",
    "No"
   ],
   "answer": "No",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ]
};
