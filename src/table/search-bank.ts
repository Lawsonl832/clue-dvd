/**
 * Item 173: the checked question bank for Search the Room, per scene. Generated from the verified questions file;
 * box = [x, y, w, h] as fractions of the picture, the part that proves the answer (zoomed in after answering).
 */
export type SearchQuestion = { id: string; q: string; choices: string[]; answer: string; box: [number, number, number, number] };

export const searchBank: Record<string, SearchQuestion[]> = {
 "hall": [
  {
   "id": "hall-lights",
   "q": "How many lamps or wall lights were lit?",
   "choices": [
    "2",
    "6",
    "5",
    "7"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-paintings",
   "q": "How many paintings hung on the walls?",
   "choices": [
    "2",
    "1",
    "3",
    "4"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-vases",
   "q": "How many vases were in the room?",
   "choices": [
    "1",
    "0",
    "2",
    "3"
   ],
   "answer": "1",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-teacups",
   "q": "How many teacups were set out?",
   "choices": [
    "0",
    "5",
    "4",
    "3"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "hall-windows",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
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
   "id": "lounge-lights",
   "q": "How many lamps or wall lights were lit?",
   "choices": [
    "3",
    "6",
    "4",
    "5"
   ],
   "answer": "3",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-paintings",
   "q": "How many paintings hung on the walls?",
   "choices": [
    "1",
    "4",
    "0",
    "2"
   ],
   "answer": "1",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-vases",
   "q": "How many vases were in the room?",
   "choices": [
    "0",
    "1",
    "3",
    "4"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-teacups",
   "q": "How many teacups were set out?",
   "choices": [
    "2",
    "4",
    "1",
    "5"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "lounge-windows",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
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
   "id": "dining-room-lights",
   "q": "How many lamps or wall lights were lit?",
   "choices": [
    "0",
    "7",
    "3",
    "1"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-room-paintings",
   "q": "How many paintings hung on the walls?",
   "choices": [
    "3",
    "2",
    "0",
    "1"
   ],
   "answer": "3",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-room-vases",
   "q": "How many vases were in the room?",
   "choices": [
    "2",
    "4",
    "1",
    "0"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-room-teacups",
   "q": "How many teacups were set out?",
   "choices": [
    "0",
    "2",
    "1",
    "4"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "dining-room-windows",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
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
   "id": "kitchen-lights",
   "q": "How many lamps or wall lights were lit?",
   "choices": [
    "2",
    "0",
    "6",
    "1"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-paintings",
   "q": "How many paintings hung on the walls?",
   "choices": [
    "0",
    "3",
    "4",
    "1"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-vases",
   "q": "How many vases were in the room?",
   "choices": [
    "0",
    "2",
    "4",
    "1"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-teacups",
   "q": "How many teacups were set out?",
   "choices": [
    "3",
    "5",
    "1",
    "2"
   ],
   "answer": "3",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "kitchen-windows",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Open",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ],
 "ballroom": [
  {
   "id": "ballroom-lights",
   "q": "How many lamps or wall lights were lit?",
   "choices": [
    "6",
    "1",
    "5",
    "0"
   ],
   "answer": "6",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-paintings",
   "q": "How many paintings hung on the walls?",
   "choices": [
    "0",
    "3",
    "4",
    "2"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-vases",
   "q": "How many vases were in the room?",
   "choices": [
    "2",
    "3",
    "0",
    "1"
   ],
   "answer": "2",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-teacups",
   "q": "How many teacups were set out?",
   "choices": [
    "0",
    "1",
    "2",
    "5"
   ],
   "answer": "0",
   "box": [
    0,
    0,
    1,
    1
   ]
  },
  {
   "id": "ballroom-windows",
   "q": "Was the window open or shut?",
   "choices": [
    "Open",
    "Shut"
   ],
   "answer": "Shut",
   "box": [
    0,
    0,
    1,
    1
   ]
  }
 ]
};
