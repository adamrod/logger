export const visibilityListeners = [];

export const reloads = { count: 0 };

export const worker = (version) => ({
  postMessage: (message, ports) => { if (message === 'version') ports[0].postMessage(version); },
});

export function fakeWorkers({ controller = null, active = controller }) {
  const listeners = [];
  const registration = {
    checks: 0,
    active,
    waiting: null,
    installing: null,
    addEventListener: () => {},
    update: async () => { registration.checks += 1; },
  };
  const workers = {
    controller,
    registration,
    ready: Promise.resolve(registration),
    register: async () => registration,
    addEventListener: (type, listener) => listeners.push(listener),
    takeOver: (next) => {
      workers.controller = next;
      listeners.forEach((listener) => listener());
    },
  };
  navigator.serviceWorker = workers;
  return workers;
}

globalThis.MessageChannel = class {
  constructor() {
    this.port1 = {};
    this.port2 = { postMessage: (data) => this.port1.onmessage({ data }) };
  }
};
location.reload = () => { reloads.count += 1; };

const addPageListener = document.addEventListener;
document.addEventListener = (type, listener, options) => {
  if (type === 'visibilitychange') visibilityListeners.push(listener);
  addPageListener(type, listener, options);
};

export const servedApp = fakeWorkers({ controller: worker(138) });
