// Run the submitted test.js against one wrong itemCount result at a time.
// Only this process's module cache changes. The PR checkout stays intact.
'use strict';

const { join } = require('node:path');
const cart = require(join(process.cwd(), 'src', 'cart.js'));
const itemCount = cart.itemCount;
const scenario = process.argv[2];
cart.itemCount = (input) => {
  const count = itemCount(input);
  if (scenario === 'empty' && count === 0) return 1;
  if (scenario === 'sum' && count > 0) return count + 1;
  return count;
};
require(join(process.cwd(), 'test.js'));
