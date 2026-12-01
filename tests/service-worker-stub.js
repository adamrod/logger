export const registration = {
  checks: 0,
  waiting: null,
  installing: null,
  addEventListener: () => {},
  update: async () => { registration.checks += 1; },
};

export const visibilityListeners = [];

const addPageListener = document.addEventListener;
document.addEventListener = (type, listener, options) => {
  if (type === 'visibilitychange') visibilityListeners.push(listener);
  addPageListener(type, listener, options);
};
navigator.serviceWorker = { controller: null, addEventListener: () => {}, register: async () => registration };
