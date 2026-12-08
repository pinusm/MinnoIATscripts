const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { Script } = require('node:vm');

const filename = path.join(__dirname, '..', 'quiat10.js');
const amdScript = new Script(readFileSync(filename, 'utf8'), { filename });

class MinnoAPI {
    current = {};
    script = { settings: {}, trialSets: {} };

    getCurrent() {
        return this.current;
    }

    addSettings(name, value) {
        this.script.settings[name] = value;
    }

    addTrialSets(name, trials) {
        if (typeof name === 'string') {
            this.script.trialSets[name] = trials;
        } else {
            Object.assign(this.script.trialSets, name);
        }
    }

    addStimulusSets() {}
    addMediaSets() {}

    addSequence(sequence) {
        this.script.sequence = sequence;
    }
}

class Scorer {
    addSettings() {}
}

// These stubs cover task initialization. Rendering and scoring run inside Minno.
const underscore = {
    defaults(target, defaults) {
        for (const key of Object.keys(defaults)) {
            if (target[key] === undefined) {
                target[key] = defaults[key];
            }
        }
        return target;
    },
    extend: Object.assign,
    get(object, propertyPath) {
        return propertyPath.split('.').reduce((value, key) => value?.[key], object);
    },
    isString: value => typeof value === 'string',
    escape: value => value,
    shuffle: values => Array.from(values),
};

function buildTask(navigator, options) {
    let extendIAT;
    amdScript.runInNewContext({
        window: { navigator, minnoJS: {} },
        define(dependencies, factory) {
            extendIAT = factory(MinnoAPI, Scorer, underscore);
        },
    });
    return extendIAT({ fullscreen: false, ...options });
}

function assertTouchControls(task) {
    for (const side of ['left', 'right']) {
        const input = task.trialSets.sort.input.find(input => input.handle === side);
        assert.equal(input.on, 'click');
        assert.equal(input.stimHandle, side);
    }
    assert.equal(task.trialSets.instructions[0].input[0].on, 'bottomTouch');
    assert.match(task.sequence[0].stimuli[0].media.html, /Touch the <b>lower\s*<\/b> green area to start/);
}

function assertKeyboardControls(task) {
    for (const [side, key] of [['left', 'e'], ['right', 'i']]) {
        const input = task.trialSets.sort.input.find(input => input.handle === side);
        assert.equal(input.on, 'keypressed');
        assert.equal(input.key, key);
    }
    assert.equal(task.trialSets.instructions[0].input[0].on, 'space');
    assert.match(task.sequence[0].stimuli[0].media.html, /Press the <b>space bar<\/b>/);
}

test('uses touch controls and instructions when touch is available', () => {
    assertTouchControls(buildTask({ maxTouchPoints: 1 }));
});

test('uses keyboard controls and instructions when there are no touch points', () => {
    assertKeyboardControls(buildTask({ maxTouchPoints: 0 }));
});

test('uses keyboard controls when the browser does not report touch points', () => {
    assertKeyboardControls(buildTask({}));
});

test('allows explicitly disabling touch mode on a touch device', () => {
    assertKeyboardControls(buildTask({ maxTouchPoints: 1 }, { isTouch: false }));
});

test('allows explicitly enabling touch mode on a non-touch device', () => {
    assertTouchControls(buildTask({ maxTouchPoints: 0 }, { isTouch: true }));
});
