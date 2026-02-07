(() => {
  const STORAGE_KEY = "nexaposts_posts";
  const ACCOUNTS_KEY = "nexaposts_accounts";
  const CURRENT_ACCOUNT_KEY = "nexaposts_current_account";
  const OWNER_SWITCH_KEY = "nexaposts_owner_switch_used";

  const form = document.getElementById("postForm");
  const postUserInput = document.getElementById("postUser");
  const postFileInput = document.getElementById("postFile");
  const postsList = document.getElementById("postsList");
  const clearButton = document.getElementById("clearPosts");
  const filterButtons = document.querySelectorAll("[data-filter]");
  const sortButtons = document.querySelectorAll("[data-sort]");
  const accountForm = document.getElementById("accountForm");
  const newAccountInput = document.getElementById("newAccount");
  const accountManualInput = document.getElementById("accountManual");
  const accountPasswordInput = document.getElementById("accountPassword");
  const loginAccountButton = document.getElementById("loginAccount");
  const logoutAccountButton = document.getElementById("logoutAccount");
  const deleteAccountButton = document.getElementById("deleteAccount");
  const deleteConfirm = document.getElementById("deleteConfirm");
  const confirmDeleteButton = document.getElementById("confirmDelete");
  const cancelDeleteButton = document.getElementById("cancelDelete");
  const newPasswordInput = document.getElementById("newPassword");
  const newPasswordConfirmInput = document.getElementById("newPasswordConfirm");
  const ownerSwitchInput = document.getElementById("ownerSwitch");
  const ownerSwitchButton = document.getElementById("ownerSwitchButton");
  const ownerVerifyBox = document.getElementById("ownerVerify");
  const ownerVerifyInput = document.getElementById("ownerVerifyInput");
  const ownerVerifyButton = document.getElementById("ownerVerifyButton");
  const ownerVerifyCountdown = document.getElementById("ownerVerifyCountdown");
  const captchaText = document.getElementById("captchaText");
  const captchaInput = document.getElementById("captchaInput");
  const refreshCaptchaButton = document.getElementById("refreshCaptcha");
  const accountStatus = document.getElementById("accountStatus");
  const banNotice = document.getElementById("banNotice");
  const banSettings = document.getElementById("banSettings");
  const banRuleSelect = document.getElementById("banRule");
  const banDaysInput = document.getElementById("banDays");
  const banHoursInput = document.getElementById("banHours");
  const banMinutesInput = document.getElementById("banMinutes");
  const banMultiSelect = document.getElementById("banMultiSelect");
  const banMultiButton = document.getElementById("banMultiButton");
  const unbanMultiButton = document.getElementById("unbanMultiButton");

  if (!form || !postsList) {
    return;
  }

  let editingId = null;
  let captchaValue = "";
  let lastRoleSnapshot = [];
  let ownerVerifyTimer = null;
  let ownerVerifyDeadline = 0;
  let ownerVerifyTarget = null;

  const hashPassword = async (value) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(value);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  const escapeHtml = (value) => {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  const generateCaptcha = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let value = "";
    for (let i = 0; i < 6; i += 1) {
      value += chars[Math.floor(Math.random() * chars.length)];
    }
    captchaValue = value;
    if (captchaText) {
      captchaText.textContent = value;
    }
    if (captchaInput) {
      captchaInput.value = "";
    }
  };

  const isCaptchaValid = () => {
    if (!captchaInput) return true;
    const input = captchaInput.value.trim().toUpperCase();
    return input.length > 0 && input === captchaValue;
  };

  const normalizeSecret = (value) => {
    return value.toLowerCase().replace(/[^a-z]/g, "");
  };

  const formatMs = (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const seconds = total % 60;
    const minutes = Math.floor(total / 60);
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  };

  const loadAccounts = () => {
    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      const accounts = raw ? JSON.parse(raw) : [];
      let changed = false;
      accounts.forEach((acct, index) => {
        if (!acct.id) {
          acct.id = String(index + 1).padStart(9, "0");
          changed = true;
        }
      });
      if (changed) {
        saveAccounts(accounts);
      }
      return accounts;
    } catch (err) {
      return [];
    }
  };

  const saveAccounts = (accounts) => {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  };

  const setStatus = (message) => {
    if (accountStatus) {
      accountStatus.textContent = message;
    }
  };

  const renderAccounts = () => {
    const current = localStorage.getItem(CURRENT_ACCOUNT_KEY);
    if (postUserInput) {
      if (current) {
        postUserInput.value = current;
        postUserInput.readOnly = true;
      } else {
        postUserInput.readOnly = false;
      }
    }
  };

  const getCurrentAccount = () => {
    const accounts = loadAccounts();
    const currentName = localStorage.getItem(CURRENT_ACCOUNT_KEY);
    const account = accounts.find((acct) => acct.name === currentName) || null;
    if (!account && currentName) {
      localStorage.removeItem(CURRENT_ACCOUNT_KEY);
    }
    return account;
  };

  const renameAccountEverywhere = (oldName, newName) => {
    const accounts = loadAccounts();
    const account = accounts.find((acct) => acct.name === oldName);
    if (account) {
      account.name = newName;
      saveAccounts(accounts);
    }
    const posts = loadPosts();
    let changed = false;
    posts.forEach((post) => {
      if (post.user === oldName) {
        post.user = newName;
        changed = true;
      }
    });
    if (changed) {
      savePosts(posts);
    }
  };

  const snapshotRoles = (accounts) => {
    return accounts.map((acct) => `${acct.name}:${acct.role || "user"}`).sort();
  };

  const banAccountByName = (name, rule = "owner-tamper") => {
    const accounts = loadAccounts();
    const account = accounts.find((acct) => acct.name === name);
    if (!account) return;
    const bannedName = `<bannneduser-${account.id}>`;
    if (account.name !== bannedName) {
      renameAccountEverywhere(account.name, bannedName);
    }
    account.name = bannedName;
    account.banned = true;
    account.banRule = rule;
    account.banUntil = Date.now() + 7 * 24 * 60 * 60 * 1000;
    account.passwordHash = undefined;
    account.role = "user";
    saveAccounts(accounts);
    renderAccounts();
    renderPosts();
    renderBanMultiSelect();
    updateBanNotice();
  };

  const showOwnerVerify = (targetName) => {
    ownerVerifyTarget = targetName;
    ownerVerifyDeadline = Date.now() + 30 * 1000;
    if (ownerVerifyBox) {
      ownerVerifyBox.hidden = false;
    }
    if (ownerVerifyCountdown) {
      ownerVerifyCountdown.textContent = `Time left: ${formatMs(ownerVerifyDeadline - Date.now())}`;
    }
    if (ownerVerifyInput) {
      ownerVerifyInput.value = "";
    }
    if (ownerVerifyTimer) {
      clearInterval(ownerVerifyTimer);
    }
    ownerVerifyTimer = window.setInterval(() => {
      const remaining = ownerVerifyDeadline - Date.now();
      if (ownerVerifyCountdown) {
        ownerVerifyCountdown.textContent = `Time left: ${formatMs(remaining)}`;
      }
      if (remaining <= 0) {
        clearInterval(ownerVerifyTimer);
        ownerVerifyTimer = null;
        if (ownerVerifyBox) ownerVerifyBox.hidden = true;
        if (ownerVerifyTarget) {
          banAccountByName(ownerVerifyTarget, "owner-tamper");
        }
        ownerVerifyTarget = null;
      }
    }, 500);
  };

  const verifyOwnerCode = () => {
    if (!ownerVerifyInput || !ownerVerifyTarget) return;
    const expected = normalizeSecret("hotel echo lima lima oscar / yankee oscar uniform / mike alpha yankee / bravo echo / oscar whiskey november echo romeo");
    if (normalizeSecret(ownerVerifyInput.value) !== expected) {
      setStatus("Owner verification failed.");
      return;
    }
    localStorage.setItem(OWNER_SWITCH_KEY, "true");
    if (ownerVerifyBox) ownerVerifyBox.hidden = true;
    if (ownerVerifyTimer) {
      clearInterval(ownerVerifyTimer);
      ownerVerifyTimer = null;
    }
    ownerVerifyTarget = null;
    setStatus("Owner verification accepted.");
  };

  const checkOwnerTamper = () => {
    const accounts = loadAccounts();
    const snapshot = snapshotRoles(accounts);
    if (lastRoleSnapshot.length === 0) {
      lastRoleSnapshot = snapshot;
      return;
    }
    if (snapshot.join("|") === lastRoleSnapshot.join("|")) {
      return;
    }
    const ownerSwitchUsed = localStorage.getItem(OWNER_SWITCH_KEY);
    if (ownerSwitchUsed) {
      lastRoleSnapshot = snapshot;
      return;
    }
    const previous = new Map(lastRoleSnapshot.map((entry) => entry.split(":")));
    const changedToOwner = accounts.find((acct) => {
      const prevRole = previous.get(acct.name);
      return acct.role === "owner" && prevRole !== "owner";
    });
    if (changedToOwner && !ownerVerifyTarget) {
      showOwnerVerify(changedToOwner.name);
    }
    lastRoleSnapshot = snapshot;
  };

  const getBanSettings = () => {
    const rule = banRuleSelect ? banRuleSelect.value : "1";
    const days = banDaysInput ? Number(banDaysInput.value || 0) : 0;
    const hours = banHoursInput ? Number(banHoursInput.value || 0) : 0;
    const minutes = banMinutesInput ? Number(banMinutesInput.value || 0) : 0;
    const durationMs = ((days * 24 + hours) * 60 + minutes) * 60 * 1000;
    return {
      rule,
      durationMs: durationMs > 0 ? durationMs : 7 * 24 * 60 * 60 * 1000,
    };
  };

  const formatCountdown = (ms) => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (value, size) => String(value).padStart(size, "0");
    return `${pad(days, 3)}:${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}`;
  };

  const updateBanNotice = () => {
    if (!banNotice) return;
    const current = getCurrentAccount();
    if (!current || !current.banned) {
      banNotice.hidden = true;
      return;
    }
    const remaining = current.banUntil ? current.banUntil - Date.now() : 0;
    if (remaining <= 0) {
      const accounts = loadAccounts();
      const match = accounts.find((acct) => acct.name === current.name);
      if (match) {
        match.banned = false;
        match.banRule = undefined;
        match.banUntil = undefined;
        saveAccounts(accounts);
      }
      renderAccounts();
      banNotice.hidden = true;
      return;
    }
    const rule = current.banRule || "1";
    const countdown = formatCountdown(remaining);
    banNotice.innerHTML = `
      <strong>Banned</strong><br>
      You have violated rule: ${rule}, You aren't unbanned until: ${countdown}, Please do not violate this rule again.
    `;
    banNotice.hidden = false;
  };

  const updateOwnerUi = () => {
    const current = getCurrentAccount();
    const isOwner = current && current.role === "owner";
    if (banSettings) {
      banSettings.style.display = isOwner ? "block" : "none";
    }
  };

  const renderBanMultiSelect = () => {
    if (!banMultiSelect) return;
    const accounts = loadAccounts();
    const banned = accounts.filter((acct) => acct.banned);
    banMultiSelect.innerHTML = banned
      .map((acct) => {
        const safeName = escapeHtml(acct.name);
        return `<option value="${safeName}">${safeName} · ${acct.id}</option>`;
      })
      .join("");
  };

  const syncAccountStatus = () => {
    const current = getCurrentAccount();
    if (!current) {
      setStatus("Not signed in.");
      if (form) {
        form.classList.add("form-disabled");
      }
      updateOwnerUi();
      updateBanNotice();
      return;
    }
    if (current.banned) {
      setStatus(`This account is banned. ID ${current.id}`);
    } else {
      setStatus(`Account ID ${current.id}`);
    }
    if (form) {
      form.classList.toggle("form-disabled", current.banned);
    }
    updateOwnerUi();
    updateBanNotice();
  };

  const loadPosts = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      return [];
    }
  };

  const savePosts = (posts) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString();
  };

  const getFilters = () => {
    const activeFilter = document.querySelector(".filter-chip[data-filter].is-active");
    const activeSort = document.querySelector(".filter-chip[data-sort].is-active");
    return {
      filter: activeFilter ? activeFilter.dataset.filter : "All",
      sort: activeSort ? activeSort.dataset.sort : "newest",
    };
  };

  const renderAttachment = (post) => {
    if (!post.attachmentData || !post.attachmentMime) {
      return "";
    }
    if (post.attachmentMime.startsWith("video/")) {
      return `<video class="attachment-media" controls src="${post.attachmentData}"></video>`;
    }
    if (post.attachmentMime.startsWith("audio/")) {
      return `<audio class="attachment-media" controls src="${post.attachmentData}"></audio>`;
    }
    if (post.attachmentMime.startsWith("image/")) {
      return `<img class="attachment-media" alt="Attachment" src="${post.attachmentData}">`;
    }
    return "";
  };

  const renderPosts = () => {
    const posts = loadPosts();
    const { filter, sort } = getFilters();

    let visible = posts.slice();

    if (filter && filter !== "All") {
      visible = visible.filter((post) => post.type === filter);
    }

    visible.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      if (sort === "oldest") {
        return a.createdAt - b.createdAt;
      }
      return b.createdAt - a.createdAt;
    });

    if (!visible.length) {
      postsList.innerHTML = `
        <div class="card card--section post-card">
          <h3 class="post-title">No posts yet</h3>
          <p class="post-text">Be the first to post something friendly and chaotic.</p>
        </div>
      `;
      return;
    }

    const currentAccount = getCurrentAccount();
    const canModerate = currentAccount && currentAccount.role === "owner";

    postsList.innerHTML = visible
      .map((post) => {
        const safeTitle = escapeHtml(post.title);
        const safeBody = escapeHtml(post.body);
        const safeUser = escapeHtml(post.user);
        const attachment = renderAttachment(post);
        const badgeClass = post.type === "Video" ? "pill pill-accent" : "pill";
        const pinnedTag = post.pinned ? `<span class="pill pill-accent">Pinned</span>` : "";
        const likes = post.likes ?? 0;
        const dislikes = post.dislikes ?? 0;
        const reposts = post.reposts ?? 0;
        const favorites = post.favorites ?? 0;
        const isOwner = currentAccount && currentAccount.name === post.user && !currentAccount.banned;
        const controls = canModerate
          ? `
          <div class="post-controls">
            <button class="control-btn" data-action="pin" data-id="${post.id}">${post.pinned ? "Unpin" : "Pin"}</button>
            <button class="control-btn" data-action="delete" data-id="${post.id}">Delete</button>
            <button class="control-btn" data-action="ban" data-user="${post.user}">Ban user</button>
          </div>
        `
          : "";
        const ownerControls = isOwner
          ? `
          <div class="post-controls">
            <button class="control-btn" data-action="edit-own" data-id="${post.id}">Edit</button>
            <button class="control-btn" data-action="delete-own" data-id="${post.id}">Delete</button>
          </div>
        `
          : "";

        if (editingId === post.id && isOwner) {
          return `
          <article class="card card--section post-card">
            <div class="post-header">
              <div>
                <h3 class="post-title">Editing post</h3>
                <p class="post-meta">${safeUser} · ${formatTime(post.createdAt)} · ${post.type}</p>
              </div>
              <div class="pill-row">
                <span class="${badgeClass}">${post.type}</span>
                ${pinnedTag}
              </div>
            </div>
            <div class="composer-form edit-form" data-edit-id="${post.id}">
              <div class="field">
                <label for="edit-title-${post.id}">Title</label>
                <input id="edit-title-${post.id}" type="text" value="${safeTitle}" maxlength="64">
              </div>
              <div class="field">
                <label for="edit-body-${post.id}">Body</label>
                <textarea id="edit-body-${post.id}" rows="4" maxlength="280">${safeBody}</textarea>
              </div>
              <div class="field-row">
                <div class="field">
                  <label for="edit-type-${post.id}">Attachment type</label>
                  <select id="edit-type-${post.id}">
                    <option value="Video" ${post.type === "Video" ? "selected" : ""}>Video</option>
                    <option value="Image" ${post.type === "Image" ? "selected" : ""}>Image</option>
                    <option value="Audio" ${post.type === "Audio" ? "selected" : ""}>Audio</option>
                    <option value="Text" ${post.type === "Text" ? "selected" : ""}>Text only</option>
                  </select>
                </div>
                <div class="field">
                  <label for="edit-file-${post.id}">Replace attachment (optional)</label>
                  <input id="edit-file-${post.id}" type="file" accept="video/*,image/*,audio/*">
                </div>
              </div>
              <div class="field">
                <label>
                  <input id="edit-clear-${post.id}" type="checkbox"> Remove attachment
                </label>
              </div>
              <div class="cta-row">
                <button class="cta" type="button" data-action="save-edit" data-id="${post.id}">Save</button>
                <button class="cta cta--ghost" type="button" data-action="cancel-edit" data-id="${post.id}">Cancel</button>
              </div>
            </div>
            ${controls}
          </article>
        `;
        }
        return `
          <article class="card card--section post-card">
            <div class="post-header">
              <div>
                <h3 class="post-title">${safeTitle}</h3>
                <p class="post-meta">${safeUser} · ${formatTime(post.createdAt)} · ${post.type}</p>
              </div>
              <div class="pill-row">
                <span class="${badgeClass}">${post.type}</span>
                ${pinnedTag}
              </div>
            </div>
            <p class="post-text">${safeBody}</p>
            ${attachment}
            <div class="reaction-row">
              <button class="reaction-btn" data-reaction="like" data-id="${post.id}">Like · ${likes}</button>
              <button class="reaction-btn" data-reaction="dislike" data-id="${post.id}">Dislike · ${dislikes}</button>
              <button class="reaction-btn" data-reaction="repost" data-id="${post.id}">Repost · ${reposts}</button>
              <button class="reaction-btn" data-reaction="favorite" data-id="${post.id}">Favorite · ${favorites}</button>
            </div>
            ${ownerControls}
            ${controls}
          </article>
        `;
      })
      .join("");
  };

  const resetFilters = (buttons, activeButton) => {
    buttons.forEach((button) => button.classList.remove("is-active"));
    activeButton.classList.add("is-active");
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const currentAccount = getCurrentAccount();
    if (!currentAccount) {
      setStatus("Sign in to post.");
      return;
    }
    const data = new FormData(form);
    const user = currentAccount?.name || data.get("user").toString().trim() || "@anon";
    const title = data.get("title").toString().trim();
    const body = data.get("body").toString().trim();
    const type = data.get("type").toString();

    if (!title || !body) {
      return;
    }

    if (currentAccount && currentAccount.banned) {
      setStatus("This account is banned and cannot post.");
      return;
    }

    const file = postFileInput?.files?.[0] || null;
    const posts = loadPosts();
    const newPost = {
      id: crypto.randomUUID(),
      user,
      title,
      body,
      type: type === "Text" ? "Text" : type,
      createdAt: Date.now(),
      pinned: false,
      likes: 0,
      dislikes: 0,
      reposts: 0,
      favorites: 0,
    };

    const finalizePost = () => {
      posts.unshift(newPost);
      savePosts(posts);
      form.reset();
      renderPosts();
    };

    if (file) {
      if (file.size > 100 * 1024 * 1024) {
        setStatus("Attachment too large. Keep it under 100MB.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        newPost.attachmentData = reader.result;
        newPost.attachmentMime = file.type;
        newPost.attachmentName = file.name;
        finalizePost();
      };
      reader.readAsDataURL(file);
      return;
    }

    finalizePost();
  });

  if (clearButton) {
    clearButton.addEventListener("click", () => {
      savePosts([]);
      renderPosts();
    });
  }

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      resetFilters(filterButtons, button);
      renderPosts();
    });
  });

  sortButtons.forEach((button) => {
    button.addEventListener("click", () => {
      resetFilters(sortButtons, button);
      renderPosts();
    });
  });

  if (accountForm && newAccountInput) {
    accountForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const rawName = newAccountInput.value.trim();
      const password = newPasswordInput ? newPasswordInput.value : "";
      const confirm = newPasswordConfirmInput ? newPasswordConfirmInput.value : "";
      if (!rawName) return;
      if (!isCaptchaValid()) {
        setStatus("Captcha incorrect. Try again.");
        generateCaptcha();
        return;
      }
      if (!password || password.length < 6) {
        setStatus("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirm) {
        setStatus("Passwords do not match.");
        return;
      }
      const name = rawName.startsWith("@") ? rawName : `@${rawName}`;
      const accounts = loadAccounts();
      if (accounts.some((acct) => acct.name.toLowerCase() === name.toLowerCase())) {
        setStatus("That account already exists.");
        return;
      }
      const nextId = String(accounts.length + 1).padStart(9, "0");
      const passwordHash = await hashPassword(password);
      accounts.push({ id: nextId, name, role: "user", banned: false, passwordHash });
      saveAccounts(accounts);
      localStorage.setItem(CURRENT_ACCOUNT_KEY, name);
      newAccountInput.value = "";
      if (newPasswordInput) newPasswordInput.value = "";
      if (newPasswordConfirmInput) newPasswordConfirmInput.value = "";
      setStatus("Account created.");
      generateCaptcha();
      renderAccounts();
      syncAccountStatus();
      renderPosts();
    });
  }

  if (loginAccountButton) {
    loginAccountButton.addEventListener("click", async () => {
      const manualRaw = accountManualInput ? accountManualInput.value.trim() : "";
      const manualName = manualRaw ? (manualRaw.startsWith("@") ? manualRaw : `@${manualRaw}`) : "";
      const name = manualName;
      if (!name) {
        setStatus("Type a username to sign in.");
        return;
      }
      const accounts = loadAccounts();
      const account = accounts.find((acct) => acct.name === name);
      if (!account) {
        setStatus("Account not found.");
        return;
      }
      if (!account.passwordHash) {
        setStatus("This account has no password. Recreate it.");
        return;
      }
      const password = accountPasswordInput ? accountPasswordInput.value : "";
      if (!password) {
        setStatus("Enter password.");
        return;
      }
      const hash = await hashPassword(password);
      if (hash !== account.passwordHash) {
        setStatus("Incorrect password.");
        return;
      }
      localStorage.setItem(CURRENT_ACCOUNT_KEY, account.name);
      if (accountPasswordInput) accountPasswordInput.value = "";
      if (accountManualInput) accountManualInput.value = "";
      setStatus("Signed in.");
      renderAccounts();
      syncAccountStatus();
      renderPosts();
    });
  }

  if (logoutAccountButton) {
    logoutAccountButton.addEventListener("click", () => {
      localStorage.removeItem(CURRENT_ACCOUNT_KEY);
      setStatus("Signed out.");
      renderAccounts();
      syncAccountStatus();
      renderPosts();
    });
  }

  if (deleteAccountButton) {
    deleteAccountButton.addEventListener("click", () => {
      const current = getCurrentAccount();
      if (!current) {
        localStorage.removeItem(CURRENT_ACCOUNT_KEY);
        setStatus("No account signed in.");
        renderAccounts();
        syncAccountStatus();
        renderPosts();
        renderBanMultiSelect();
        return;
      }
      if (deleteConfirm) {
        deleteConfirm.hidden = false;
      }
    });
  }

  if (cancelDeleteButton) {
    cancelDeleteButton.addEventListener("click", () => {
      if (deleteConfirm) {
        deleteConfirm.hidden = true;
      }
    });
  }

  if (confirmDeleteButton) {
    confirmDeleteButton.addEventListener("click", () => {
      const current = getCurrentAccount();
      if (!current) {
        if (deleteConfirm) deleteConfirm.hidden = true;
        return;
      }
      const deletedName = `deleteduser-${current.id}`;
      if (current.name !== deletedName) {
        renameAccountEverywhere(current.name, deletedName);
      }
      const accounts = loadAccounts();
      const account = accounts.find((acct) => acct.name === deletedName);
      if (account) {
        account.banned = true;
        account.banRule = "deleted";
        account.banUntil = Date.now() + 1000 * 60 * 60 * 24 * 365 * 100;
        account.passwordHash = undefined;
        account.role = "user";
      }
      saveAccounts(accounts);
      localStorage.removeItem(CURRENT_ACCOUNT_KEY);
      setStatus("Account deleted.");
      if (deleteConfirm) deleteConfirm.hidden = true;
      renderAccounts();
      syncAccountStatus();
      renderPosts();
      renderBanMultiSelect();
      window.setTimeout(() => {
        window.location.reload();
      }, 150);
    });
  }

  postsList.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const reaction = target.getAttribute("data-reaction");
    const postId = target.getAttribute("data-id");
    const action = target.getAttribute("data-action");
    const banUser = target.getAttribute("data-user");

    if (reaction && postId) {
      const posts = loadPosts();
      const post = posts.find((item) => item.id === postId);
      if (!post) return;
      post.likes = post.likes ?? 0;
      post.dislikes = post.dislikes ?? 0;
      post.reposts = post.reposts ?? 0;
      post.favorites = post.favorites ?? 0;
      if (reaction === "like") post.likes += 1;
      if (reaction === "dislike") post.dislikes += 1;
      if (reaction === "repost") post.reposts += 1;
      if (reaction === "favorite") post.favorites += 1;
      savePosts(posts);
      renderPosts();
      return;
    }

    if (action && postId) {
      const currentAccount = getCurrentAccount();
      const posts = loadPosts();
      const index = posts.findIndex((item) => item.id === postId);
      if (index === -1) return;
      if (action === "delete" || action === "pin") {
        if (!currentAccount || currentAccount.role !== "owner") {
          return;
        }
        if (action === "delete") {
          posts.splice(index, 1);
        }
        if (action === "pin") {
          posts[index].pinned = !posts[index].pinned;
        }
        savePosts(posts);
        renderPosts();
        return;
      }
      if (action === "edit-own" || action === "delete-own") {
        if (!currentAccount || currentAccount.banned || currentAccount.name !== posts[index].user) {
          return;
        }
        if (action === "edit-own") {
          editingId = postId;
          renderPosts();
          return;
        }
        if (action === "delete-own") {
          posts.splice(index, 1);
          savePosts(posts);
          renderPosts();
          return;
        }
      }
    }

    if (action === "save-edit" && postId) {
      const posts = loadPosts();
      const post = posts.find((item) => item.id === postId);
      const currentAccount = getCurrentAccount();
      if (!post || !currentAccount || currentAccount.banned || currentAccount.name !== post.user) {
        return;
      }
      const titleInput = document.getElementById(`edit-title-${postId}`);
      const bodyInput = document.getElementById(`edit-body-${postId}`);
      const typeInput = document.getElementById(`edit-type-${postId}`);
      const fileInput = document.getElementById(`edit-file-${postId}`);
      const clearInput = document.getElementById(`edit-clear-${postId}`);
      post.title = titleInput ? titleInput.value.trim() : post.title;
      post.body = bodyInput ? bodyInput.value.trim() : post.body;
      post.type = typeInput ? typeInput.value : post.type;

      const finalizeEdit = () => {
        savePosts(posts);
        editingId = null;
        renderPosts();
      };

      if (clearInput && clearInput.checked) {
        post.attachmentData = undefined;
        post.attachmentMime = undefined;
        post.attachmentName = undefined;
      }

      const newFile = fileInput?.files?.[0] || null;
      if (newFile) {
        if (newFile.size > 2 * 1024 * 1024) {
          setStatus("Attachment too large. Keep it under 2MB.");
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          post.attachmentData = reader.result;
          post.attachmentMime = newFile.type;
          post.attachmentName = newFile.name;
          finalizeEdit();
        };
        reader.readAsDataURL(newFile);
        return;
      }

      finalizeEdit();
      return;
    }

    if (action === "cancel-edit" && postId) {
      editingId = null;
      renderPosts();
      return;
    }

    if (action === "ban" && banUser) {
      const currentAccount = getCurrentAccount();
      if (!currentAccount || currentAccount.role !== "owner") {
        return;
      }
      const accounts = loadAccounts();
      const account = accounts.find((acct) => acct.name === banUser);
      if (account && account.role !== "owner") {
        const { rule, durationMs } = getBanSettings();
        const bannedName = `<bannneduser-${account.id}>`;
        if (account.name !== bannedName) {
          renameAccountEverywhere(account.name, bannedName);
        }
        account.name = bannedName;
        account.banned = true;
        account.banRule = rule;
        account.banUntil = Date.now() + durationMs;
        account.passwordHash = undefined;
        account.role = "user";
        saveAccounts(accounts);
        renderAccounts();
        setStatus(`${banUser} banned.`);
        updateBanNotice();
        renderBanMultiSelect();
      }
    }
  });

  if (refreshCaptchaButton) {
    refreshCaptchaButton.addEventListener("click", () => {
      generateCaptcha();
    });
  }

  if (ownerSwitchButton) {
    ownerSwitchButton.addEventListener("click", () => {
      if (localStorage.getItem(OWNER_SWITCH_KEY)) {
        setStatus("Owner switch already used.");
        return;
      }
      const current = getCurrentAccount();
      if (!current) {
        setStatus("Sign in first.");
        return;
      }
      const raw = ownerSwitchInput ? ownerSwitchInput.value : "";
      const expected = normalizeSecret("hotel echo yankee / tango hotel echo romeo echo / papa alpha hotel / lima mike alpha oscar");
      if (normalizeSecret(raw) !== expected) {
        setStatus("Owner switch key invalid.");
        return;
      }
      const accounts = loadAccounts();
      const account = accounts.find((acct) => acct.name === current.name);
      if (!account) {
        setStatus("Account not found.");
        return;
      }
      account.role = "owner";
      saveAccounts(accounts);
      localStorage.setItem(OWNER_SWITCH_KEY, "true");
      if (ownerSwitchInput) ownerSwitchInput.value = "";
      setStatus("Owner switch enabled (one-time).");
      renderAccounts();
      syncAccountStatus();
      renderPosts();
    });
  }

  if (ownerVerifyButton) {
    ownerVerifyButton.addEventListener("click", () => {
      verifyOwnerCode();
    });
  }

  generateCaptcha();
  renderAccounts();
  syncAccountStatus();
  renderPosts();
  updateOwnerUi();
  updateBanNotice();
  renderBanMultiSelect();
  checkOwnerTamper();
  setInterval(checkOwnerTamper, 500);
  if (banMultiButton && unbanMultiButton) {
    banMultiButton.addEventListener("click", () => {
      const currentAccount = getCurrentAccount();
      if (!currentAccount || currentAccount.role !== "owner") return;
      const selected = Array.from(banMultiSelect?.selectedOptions || []).map((opt) => opt.value);
      if (!selected.length) return;
      const accounts = loadAccounts();
      const { rule, durationMs } = getBanSettings();
      accounts.forEach((acct) => {
        if (selected.includes(acct.name) && acct.role !== "owner") {
          const bannedName = `<bannneduser-${acct.id}>`;
          if (acct.name !== bannedName) {
            renameAccountEverywhere(acct.name, bannedName);
          }
          acct.name = bannedName;
          acct.banned = true;
          acct.banRule = rule;
          acct.banUntil = Date.now() + durationMs;
          acct.passwordHash = undefined;
          acct.role = "user";
        }
      });
      saveAccounts(accounts);
      renderAccounts();
      renderBanMultiSelect();
      updateBanNotice();
    });

    unbanMultiButton.addEventListener("click", () => {
      const currentAccount = getCurrentAccount();
      if (!currentAccount || currentAccount.role !== "owner") return;
      const selected = Array.from(banMultiSelect?.selectedOptions || []).map((opt) => opt.value);
      if (!selected.length) return;
      const accounts = loadAccounts();
      accounts.forEach((acct) => {
        if (selected.includes(acct.name) && acct.role !== "owner") {
          acct.banned = false;
          acct.banRule = undefined;
          acct.banUntil = undefined;
        }
      });
      saveAccounts(accounts);
      renderAccounts();
      renderBanMultiSelect();
      updateBanNotice();
    });
  }
  setInterval(updateBanNotice, 1000);
})();
