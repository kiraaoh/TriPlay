const preferences = {
  read(name) {
    try {
      return localStorage.getItem('triplay.' + name);
    } catch {
      return null;
    }
  },

  write(name, value) {
    try {
      localStorage.setItem('triplay.' + name, value);
    } catch {
      // Preferences remain usable for this visit if storage is blocked.
    }
  }
};
