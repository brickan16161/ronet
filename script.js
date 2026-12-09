const SUPABASE_URL = "https://jmnarxzikimgzdfyttbx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImptbmFyeHppa2ltZ3pkZnl0dGJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3Mzc2NjMsImV4cCI6MjExMjMxMzY2M30.e8FcnL_qeZj8llvbzM3S2yhzBHeV5lVHx-cN0Lv2now";

let client = null;
try {
  client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} catch (err) {
  client = null;
}

function ready() {
  let msg = document.getElementById("msg");
  if (client === null) {
    msg.textContent = "supabase is not set up yet";
    return false;
  }
  return true;
}

function setCookie(token) {
  document.cookie = ".RONESECURITY=" + token + "; path=/; max-age=31536000; Secure";
}

function killCookie() {
  document.cookie = ".RONESECURITY=; path=/; max-age=0";
}

function becomeAdmin(user) {
  return client.from("ronet_admins").insert({ user_id: user.id }).then(() => {
    return true;
  }).catch(() => {
    return false;
  });
}

function signUp() {
  let field = document.getElementById("username") || document.getElementById("email");
  let username = field.value.trim().toLowerCase();
  let password = document.getElementById("password").value;
  let msg = document.getElementById("msg");
  if (ready() === false) {
    return;
  }
  if (username === "" || password === "") {
    msg.textContent = "fill in username and password";
    return;
  }
  if (username.match(/^[a-z0-9_]+$/) === null) {
    msg.textContent = "only letters numbers and underscore";
    return;
  }
  client.auth.signUp({ email: username + "@ronet.local", password: password }).then(result => {
    if (result.error) {
      msg.textContent = signUpMessage(result.error.message);
    } else if (result.data.session) {
      setCookie(result.data.session.access_token);
      becomeAdmin(result.data.user).then(() => {
        window.location.href = "index.html";
      });
    } else {
      msg.textContent = "turn off confirm email in supabase";
    }
  });
}

function signUpMessage(text) {
  if (text.indexOf("already registered") !== -1) {
    return "username already taken";
  }
  if (text.indexOf("Password") !== -1) {
    return "password too short";
  }
  if (text.indexOf("Email rate limit exceeded") !== -1) {
    return "turn off confirm email in supabase";
  }
  if (text.indexOf("rate limit") !== -1) {
    return "try again later";
  }
  return "could not sign up";
}

function signIn() {
  let field = document.getElementById("username") || document.getElementById("email");
  let username = field.value.trim().toLowerCase();
  let password = document.getElementById("password").value;
  let msg = document.getElementById("msg");
  if (ready() === false) {
    return;
  }
  client.auth.signInWithPassword({ email: username + "@ronet.local", password: password }).then(result => {
    if (result.error) {
      msg.textContent = signInMessage(result.error.message);
    } else {
      setCookie(result.data.session.access_token);
      becomeAdmin(result.data.user).then(() => {
        window.location.href = "index.html";
      });
    }
  });
}

function signInMessage(text) {
  if (text.indexOf("Invalid login credentials") !== -1) {
    return "wrong username or password";
  }
  if (text.indexOf("Email not confirmed") !== -1) {
    return "turn off confirm email in supabase";
  }
  if (text.indexOf("rate limit") !== -1) {
    return "try again later";
  }
  return "could not sign in";
}

function signOut() {
  client.auth.signOut().then(() => {
    killCookie();
    window.location.href = "signin.html";
  });
}

function sendRequest() {
  let name = document.getElementById("name").value.trim();
  let link = document.getElementById("link").value.trim();
  let linktype = document.getElementById("linktype").value;
  let section = document.getElementById("section").value;
  let from = document.getElementById("from").value.trim();
  let to = document.getElementById("to").value.trim();
  let msg = document.getElementById("msg");
  if (ready() === false) {
    return;
  }
  if (name === "" || link === "" || from === "" || to === "") {
    msg.textContent = "fill in everything";
    return;
  }
  if (from.length !== 4 || isNaN(from) || to.length !== 4 || isNaN(to)) {
    msg.textContent = "years must be 4 numbers";
    return;
  }
  client.from("ronet_requests").insert({ name: name, link: link, linktype: linktype, section: section, years: from + "-" + to, status: "pending" }).then(result => {
    if (result.error) {
      msg.textContent = "could not send request";
    } else {
      msg.textContent = "request sent, waiting for admin";
      document.getElementById("name").value = "";
      document.getElementById("link").value = "";
      document.getElementById("from").value = "";
      document.getElementById("to").value = "";
    }
  });
}

function accept(id) {
  client.from("ronet_requests").update({ status: "accepted" }).eq("id", id).then(result => {
    if (result.error) {
      document.getElementById("msg").textContent = "could not accept";
    } else {
      loadAdmin();
    }
  });
}

function requestRow(request) {
  let center = document.createElement("center");
  let p = document.createElement("p");
  p.textContent = request.name + " (" + request.years + ") " + request.section + " ";
  let a = document.createElement("a");
  a.href = request.link;
  if (request.linktype === "discord") {
    a.textContent = "Discord";
  } else {
    a.textContent = "URL";
  }
  p.appendChild(a);
  let btn = document.createElement("button");
  btn.textContent = "accept";
  btn.onclick = function() {
    accept(request.id);
  };
  center.appendChild(p);
  center.appendChild(btn);
  return center;
}

function loadAdmin() {
  let msg = document.getElementById("msg");
  client.auth.getUser().then(result => {
    if (result.data.user === null) {
      msg.textContent = "sign in as admin to see requests";
      return;
    }
    client.from("ronet_admins").select("*").eq("user_id", result.data.user.id).then(check => {
      if (check.error || check.data.length === 0) {
        msg.textContent = "you are not admin";
        return;
      }
      client.from("ronet_requests").select("*").eq("status", "pending").order("id").then(list => {
        if (list.error) {
          msg.textContent = "could not load requests";
          return;
        }
        let box = document.getElementById("List");
        box.innerHTML = "";
        for (let i = 0; i < list.data.length; i++) {
          box.appendChild(requestRow(list.data[i]));
        }
        if (list.data.length === 0) {
          msg.textContent = "no requests";
        }
      });
    });
  });
}

function addToList(request) {
  let headings = document.querySelectorAll("h1");
  let spot = null;
  for (let i = 0; i < headings.length; i++) {
    if (headings[i].textContent.toLowerCase() === request.section) {
      if (i + 1 < headings.length) {
        spot = headings[i + 1].parentNode;
      }
      break;
    }
  }
  let center = document.createElement("center");
  let p = document.createElement("p");
  p.textContent = request.name + " (" + request.years + ") ";
  let a = document.createElement("a");
  a.href = request.link;
  if (request.linktype === "discord") {
    a.textContent = "Discord";
  } else {
    a.textContent = "URL";
  }
  p.appendChild(a);
  center.appendChild(p);
  let br = document.createElement("br");
  if (spot) {
    spot.parentNode.insertBefore(center, spot);
    spot.parentNode.insertBefore(br, spot);
  } else {
    document.body.appendChild(center);
    document.body.appendChild(br);
  }
}

function loadList() {
  client.from("ronet_requests").select("*").eq("status", "accepted").order("id").then(result => {
    if (result.error) {
      return;
    }
    for (let i = 0; i < result.data.length; i++) {
      addToList(result.data[i]);
    }
  });
}

let nav = document.querySelector(".Nav");
let form = document.querySelector(".Form");
let signout = document.querySelector(".SignOut");
let msg = document.getElementById("msg");

function setNav(email) {
  let links = nav.querySelectorAll("a");
  for (let i = 0; i < links.length; i++) {
    if (links[i].getAttribute("href") === "signin.html") {
      links[i].textContent = email;
    }
  }
}

if (client) {
  client.auth.getUser().then(result => {
    if (result.data.user) {
      let username = result.data.user.email.split("@")[0];
      setNav(username);
      if (form && document.title === "Sign in") {
        form.style.display = "none";
      }
      if (signout) {
        signout.style.display = "block";
        msg.textContent = "signed in as " + username;
      }
      client.from("ronet_admins").select("*").eq("user_id", result.data.user.id).then(check => {
        if (check.data && check.data.length > 0 && nav && document.querySelector('a[href="admin.html"]') === null) {
          let adminLink = document.createElement("a");
          adminLink.href = "admin.html";
          adminLink.textContent = "admin";
          nav.appendChild(document.createTextNode(" | "));
          nav.appendChild(adminLink);
        }
      });
    }
  });
  if (document.title === "rev list") {
    loadList();
  }
  if (document.title === "Admin") {
    loadAdmin();
  }
}
