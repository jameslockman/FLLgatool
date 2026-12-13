const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function loadSettings(search, savedSettings = {}) {
    const fields = {
        sheetUrl: { value: '' },
        apiKey: { value: '', type: 'password' },
        toggleApiKeyBtn: { setAttribute() {} }
    };
    const context = vm.createContext({
        URLSearchParams,
        window: { location: { search } },
        document: {
            addEventListener() {},
            getElementById: id => fields[id]
        },
        localStorage: {
            getItem: key => savedSettings[key] ?? null,
            setItem() {
                assert.fail('Opening a link must not save settings');
            }
        }
    });
    vm.runInContext(source, context);
    const viewer = vm.runInContext(
        'Object.create(TournamentScheduleViewer.prototype)', context
    );
    viewer.sheetUrl = '';
    viewer.apiKey = '';
    viewer.loadSavedSettings();
    return { viewer, fields };
}

test('sheetUrl pre-fills and overrides the saved URL without saving it', () => {
    const sheetUrl = 'https://docs.google.com/spreadsheets/d/example/edit?usp=sharing&foo=bar#gid=42';
    const { viewer, fields } = loadSettings(
        `?other=value&sheetUrl=${encodeURIComponent(` ${sheetUrl} `)}`,
        { fll_sheet_url: 'https://docs.google.com/spreadsheets/d/saved/edit' }
    );
    assert.equal(fields.sheetUrl.value, sheetUrl);
    assert.equal(viewer.sheetUrl, sheetUrl);
});

test('missing and blank sheetUrl parameters preserve saved settings', () => {
    for (const search of ['', '?other=value', '?sheetUrl=', '?sheetUrl=%20%20']) {
        const { viewer, fields } = loadSettings(search, {
            fll_sheet_url: 'saved-url',
            fll_api_key: 'saved-key'
        });
        assert.equal(fields.sheetUrl.value, 'saved-url');
        assert.equal(viewer.sheetUrl, 'saved-url');
        assert.equal(fields.apiKey.value, 'saved-key');
        assert.equal(viewer.apiKey, 'saved-key');
        assert.equal(fields.toggleApiKeyBtn.hidden, false);
    }
});

test('sheetUrl works without previously saved settings', () => {
    const sheetUrl = 'https://docs.google.com/spreadsheets/d/example/edit';
    const { viewer, fields } = loadSettings(`?sheetUrl=${encodeURIComponent(sheetUrl)}`);
    assert.equal(fields.sheetUrl.value, sheetUrl);
    assert.equal(viewer.sheetUrl, sheetUrl);
    assert.equal(fields.apiKey.value, '');
});

test('no parameter and no saved settings leave the sheet URL empty', () => {
    const { viewer, fields } = loadSettings('');
    assert.equal(fields.sheetUrl.value, '');
    assert.equal(viewer.sheetUrl, '');
    assert.equal(fields.toggleApiKeyBtn.hidden, true);
});

test('API key button reveals and masks the key without changing its value', () => {
    const elements = new Map();
    function getElement(id) {
        if (!elements.has(id)) {
            elements.set(id, {
                listeners: {},
                attributes: {},
                addEventListener(event, listener) {
                    this.listeners[event] = listener;
                },
                setAttribute(name, value) {
                    this.attributes[name] = value;
                }
            });
        }
        return elements.get(id);
    }
    const context = vm.createContext({
        document: {
            addEventListener() {},
            getElementById: getElement,
            querySelectorAll: () => [],
            querySelector: getElement
        },
        window: { addEventListener() {} }
    });
    vm.runInContext(source, context);
    vm.runInContext(
        'TournamentScheduleViewer.prototype.initializeEventListeners.call(Object.create(TournamentScheduleViewer.prototype))',
        context
    );
    const input = getElement('apiKey');
    input.type = 'password';
    input.value = 'test-key';
    const button = getElement('toggleApiKeyBtn');
    input.listeners.input();
    assert.equal(button.hidden, false);
    button.listeners.click({ currentTarget: button });
    assert.equal(input.type, 'text');
    assert.equal(input.value, 'test-key');
    assert.equal(button.textContent, 'Hide API Key');
    assert.equal(button.attributes['aria-pressed'], 'true');
    button.listeners.click({ currentTarget: button });
    assert.equal(input.type, 'password');
    assert.equal(input.value, 'test-key');
    assert.equal(button.textContent, 'Show API Key');
    assert.equal(button.attributes['aria-pressed'], 'false');
    button.listeners.click({ currentTarget: button });
    input.value = '';
    input.listeners.input();
    assert.equal(button.hidden, true);
    assert.equal(input.type, 'password');
    assert.equal(button.textContent, 'Show API Key');
    assert.equal(button.attributes['aria-pressed'], 'false');
    input.value = '   ';
    input.listeners.input();
    assert.equal(button.hidden, true);
    input.value = 'replacement-key';
    input.listeners.input();
    assert.equal(button.hidden, false);
    assert.equal(input.type, 'password');
});
