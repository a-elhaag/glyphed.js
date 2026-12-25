"""python test_learn.py"""
import numpy as np

import learn

page = np.zeros((200, 600), bool)
for x in (40, 160, 280, 400):
    page[80:84, x : x + 80] = page[80:120, x : x + 4] = page[116:120, x : x + 80] = True
words = learn.find_words(page)
assert len(words) == 4, len(words)
assert learn.trace(np.pad(words[0][0], 2))
(line,) = learn.path_lines("M0 0 C 0 4 4 4 4 0 L6 0")
assert np.allclose(line[[0, -1]], [(0, 0), (6, 0)])
print("ok")
