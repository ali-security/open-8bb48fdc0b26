// The test.js file is upstream's manual smoke suite: its tests only check that open() does not throw
// (no assertions), so ava's default failWithoutAssertions would fail every one of them.
export default {
	failWithoutAssertions: false
};
