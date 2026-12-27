const $=id=>document.getElementById(id);
const supabaseClient=window.supabase?.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
let currentWeather=null;

function toast(message){
 const el=$("toast");el.textContent=message;el.style.display="block";
 setTimeout(()=>el.style.display="none",3500);
}

async function searchCity(city){
 if(!city?.trim())return toast("Please enter a city name.");
 try{
  $("cityName").textContent="Searching...";
  const geo=await fetch("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(city)+"&count=1&language=en&format=json");
  const gd=await geo.json();
  if(!gd.results?.length)throw Error("City not found. Try another name.");
  const place=gd.results[0];
  const url=`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=7`;
  const response=await fetch(url);
  if(!response.ok)throw Error("Weather service unavailable.");
  const data=await response.json();currentWeather=data;
  const c=data.current;
  $("cityName").textContent=place.name+", "+(place.country||"");
  $("weatherDescription").textContent=weatherText(c.weather_code);
  $("temperature").textContent=Math.round(c.temperature_2m)+"°";
  $("feelsLike").textContent=Math.round(c.apparent_temperature)+"°";
  $("humidity").textContent=c.relative_humidity_2m+"%";
  $("wind").textContent=c.wind_speed_10m+" km/h";
  $("uv").textContent=data.daily.uv_index_max[0]??"--";
  renderForecast(data.daily);
  processWeatherAlerts(data, $("cityName").textContent);
  toast("Weather updated successfully.");
 }catch(e){$("cityName").textContent="Weather unavailable";toast(e.message);}
}

function weatherText(code){
 if(code===0)return "Clear sky";
 if([1,2,3].includes(code))return "Partly cloudy";
 if([45,48].includes(code))return "Fog";
 if([51,53,55,61,63,65,80,81,82].includes(code))return "Rain";
 if([71,73,75,77,85,86].includes(code))return "Snow";
 if([95,96,99].includes(code))return "Thunderstorm";
 return "Changing conditions";
}

function renderForecast(daily){
 $("forecastGrid").innerHTML=daily.time.map((day,i)=>`
 <article><strong>${new Date(day+"T12:00:00").toLocaleDateString("en",{weekday:"short",day:"numeric"})}</strong>
 <h2>${weatherText(daily.weather_code[i])}</h2>
 <p>↑ ${Math.round(daily.temperature_2m_max[i])}° &nbsp; ↓ ${Math.round(daily.temperature_2m_min[i])}°</p>
 <small>UV Index: ${daily.uv_index_max[i]}</small></article>`).join("");
}

$("searchBtn").onclick=()=>searchCity($("cityInput").value);
$("cityInput").addEventListener("keydown",e=>{if(e.key==="Enter")searchCity($("cityInput").value)});

$("locationBtn").onclick=()=>{
 if(!navigator.geolocation)return toast("Location is not supported.");

 toast("Getting your location...");

 navigator.geolocation.getCurrentPosition(async p=>{
  try{
   const lat=p.coords.latitude;
   const lon=p.coords.longitude;

   const weatherUrl=`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=7`;

   const [weatherResponse,placeResponse]=await Promise.all([
    fetch(weatherUrl),
    fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&addressdetails=1`)
   ]);

   if(!weatherResponse.ok)throw Error("Weather service unavailable.");

   const data=await weatherResponse.json();
   const placeData=placeResponse.ok?await placeResponse.json():{};
   const a=placeData.address||{};

   const placeName=
    a.village||a.town||a.city||a.municipality||
    a.suburb||a.county||a.state_district||
    a.state||"Your Current Location";

   currentWeather=data;
   const c=data.current;

   $("cityName").textContent=placeName+(a.state?", "+a.state:"");
   $("weatherDescription").textContent=weatherText(c.weather_code);
   $("temperature").textContent=Math.round(c.temperature_2m)+"°";
   $("feelsLike").textContent=Math.round(c.apparent_temperature)+"°";
   $("humidity").textContent=c.relative_humidity_2m+"%";
   $("wind").textContent=c.wind_speed_10m+" km/h";
   $("uv").textContent=data.daily.uv_index_max[0]??"--";

   renderForecast(data.daily);
   processWeatherAlerts(data, $("cityName").textContent);
   toast("Location weather updated!");
  }catch(e){
   toast("Location lookup failed: "+e.message);
  }
 },e=>{
  if(e.code===1)toast("Please allow location permission.");
  else if(e.code===2)toast("Location unavailable. Check GPS or network.");
  else toast("Location request timed out. Try again.");
 },{enableHighAccuracy:true,timeout:20000,maximumAge:60000});
};

let mode="login";
function openModal(type){
 mode=type;$("modalTitle").textContent=type==="login"?"Welcome Back":"Create Account";$("authName").style.display=type==="signup"?"":"none";
 $("authMessage").textContent="";$("authModal").classList.add("show");
}
$("loginBtn").onclick=()=>openModal("login");
$("signupBtn").onclick=()=>openModal("signup");
$("closeModal").onclick=()=>$("authModal").classList.remove("show");

$("authSubmit").onclick=async()=>{
 const email=$("authEmail").value.trim(),password=$("authPassword").value;
 if(!email||!password)return $("authMessage").textContent="Enter email and password.";
 if(!supabaseClient)return $("authMessage").textContent="Supabase configuration unavailable.";
 $("authMessage").textContent="Please wait...";
 try{
  const result=mode==="signup"
   ?await supabaseClient.auth.signUp({email,password,options:{data:{full_name:$("authName").value.trim()}}})
   :await supabaseClient.auth.signInWithPassword({email,password});
  if(result.error)throw result.error;
  $("authMessage").textContent=mode==="signup"?"Account created. Check your email if confirmation is required.":"Login successful!";
  if(result.data.user)$("userName").textContent=result.data.user.email;
  if(mode==="login")setTimeout(()=>$("authModal").classList.remove("show"),1200);
 }catch(e){$("authMessage").textContent=e.message;}
};

const favorites=JSON.parse(localStorage.getItem("wg_favorites")||"[]");
function renderFavorites(){
 $("favoriteList").innerHTML=favorites.map((x,i)=>`<div class="favorite-city-item"><span class="favorite-city-name">📍 ${escapeText(x)}</span><div class="favorite-actions"><button class="btn primary" data-city="${escapeText(x)}">View</button><button class="btn" data-delete="${i}">Delete</button></div></div>`).join("");
 $("favoriteList").querySelectorAll("button[data-city]").forEach(b=>{
  b.onclick=()=>{
  searchCity(b.dataset.city);
  document.querySelector(".weather-card").scrollIntoView({behavior:"smooth",block:"center"});
};
 });
 $("favoriteList").querySelectorAll("button[data-delete]").forEach(b=>{
  b.onclick=()=>{
   favorites.splice(Number(b.dataset.delete),1);
   localStorage.setItem("wg_favorites",JSON.stringify(favorites));
   renderFavorites();
   toast("Favourite city removed.");
  };
 });
}
function escapeText(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("favoriteBtn").onclick=()=>{
 const city=$("favoriteCity").value.trim();
 if(!city)return toast("Enter a city first.");
 if(!favorites.includes(city)){favorites.push(city);localStorage.setItem("wg_favorites",JSON.stringify(favorites));}
 $("favoriteCity").value="";renderFavorites();toast("Favourite city saved.");
};
renderFavorites();

$("savePreferences").onclick=()=>{
 const prefs={browser:$("browserAlerts").checked,email:$("emailAlerts").checked};
 localStorage.setItem("wg_preferences",JSON.stringify(prefs));
 if(prefs.browser&&"Notification"in window&&Notification.permission==="default")Notification.requestPermission();
 toast("Preferences saved on this browser.");
};
const saved=JSON.parse(localStorage.getItem("wg_preferences")||"{}");
$("browserAlerts").checked=!!saved.browser;
$("emailAlerts").checked=!!saved.email;

(async()=>{
 if(supabaseClient){
  const {data}=await supabaseClient.auth.getSession();
  if(data.session?.user)$("userName").textContent=data.session.user.email;
 }
 searchCity("Jamshedpur");
})();

// WEATHERGUARD AUTH UI FIX
(async()=>{
 const client=window.supabase?.createClient
 ? window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY)
 : null;
 if(!client)return;

 const login=document.getElementById("loginBtn");
 const signup=document.getElementById("signupBtn");
 const name=document.getElementById("userName");
 if(!login||!signup||!name)return;

 const logout=document.createElement("button");
 logout.id="logoutBtn";
 logout.className="btn outline";
 logout.textContent="Logout";
 logout.style.display="none";
 signup.after(logout);

 const render=(user)=>{
  login.style.display=user?"none":"";
  signup.style.display=user?"none":"";
  logout.style.display=user?"":"none";
  name.textContent=user?"Welcome, "+(user.user_metadata?.full_name||user.user_metadata?.name||user.user_metadata?.display_name||user.email?.split("@")[0]||"User")+"!":"";
 };

 logout.onclick=async()=>{
  logout.disabled=true;
  const {error}=await client.auth.signOut();
  logout.disabled=false;
  if(error)alert(error.message);
 };

 client.auth.onAuthStateChange((event,session)=>render(session?.user||null));
 const {data,error}=await client.auth.getSession();
 if(!error)render(data.session?.user||null);

})();


// ================= WEATHERGUARD ALERT ENGINE =================

const WG_ALERT_KEY = "wg_weather_alert_history";
const WG_SENT_KEY = "wg_weather_alert_sent";

function wgRead(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
        return fallback;
    }
}

function wgEscape(value) {
    return String(value).replace(/[&<>"']/g, c => ({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[c]));
}

function renderAlertHistory() {
    const box = $("alertHistory");
    if (!box) return;

    const history = wgRead(WG_ALERT_KEY, []);

    if (!history.length) {
        box.textContent = "No weather alerts yet. Weather updates will appear here.";
        return;
    }

    box.innerHTML = history.slice(0, 15).map(item => `
        <div class="wg-history-item">
            <strong>${wgEscape(item.title)}</strong>
            <p>${wgEscape(item.city)} — ${wgEscape(item.message)}</p>
            <small>${wgEscape(item.time)}</small>
        </div>
    `).join("");
}

function processWeatherAlerts(data, city) {
    if (!data || !data.current) return;

    const c = data.current;
    const code = Number(c.weather_code);
    const wind = Number(c.wind_speed_10m || 0);
    const rain = Number(c.precipitation || 0);
    const maxTemp = Number(data.daily?.temperature_2m_max?.[0] || 0);

    const alerts = [];

    if ([65, 82].includes(code) || (rain >= 7.5 && [51,53,55,61,63,80,81].includes(code))) {
        alerts.push({
            type: "heavy-rain",
            title: "Heavy Rain Alert",
            message: "Heavy rainfall conditions detected. Carry rain protection and avoid waterlogged roads."
        });
    }

    if ([95, 96, 99].includes(code)) {
        alerts.push({
            type: "thunderstorm",
            title: "Thunderstorm Alert",
            message: "Thunderstorm conditions detected. Stay indoors and avoid open areas."
        });
    }

    if (wind >= 50) {
        alerts.push({
            type: "strong-wind",
            title: "Strong Wind Alert",
            message: "Strong winds detected. Stay away from weak structures, trees and loose outdoor objects."
        });
    }

    if (maxTemp >= 40) {
        alerts.push({
            type: "extreme-heat",
            title: "Extreme Heat Alert",
            message: "Forecast maximum temperature is at least 40°C. Drink water and avoid prolonged outdoor exposure."
        });
    }

    const history = wgRead(WG_ALERT_KEY, []);
    const sent = wgRead(WG_SENT_KEY, []);
    const prefs = wgRead("wg_preferences", {});
    const today = new Date().toLocaleDateString("en-CA");

    alerts.forEach(alert => {
        const key = `${city}|${alert.type}|${today}`;

        if (sent.includes(key)) return;

        const item = {
            ...alert,
            city: city || "Selected location",
            time: new Date().toLocaleString()
        };

        history.unshift(item);
        sent.push(key);

        if (
            prefs.browser &&
            "Notification" in window &&
            Notification.permission === "granted"
        ) {
            try {
                new Notification("WeatherGuard: " + alert.title, {
                    body: item.city + ". " + alert.message,
                    tag: key
                });
            } catch (e) {
                console.warn("Browser notification unavailable:", e);
            }
        }
    });

    localStorage.setItem(WG_ALERT_KEY, JSON.stringify(history.slice(0, 50)));
    localStorage.setItem(WG_SENT_KEY, JSON.stringify(sent.slice(-200)));

    renderAlertHistory();
}

// ================= CLICKABLE INFORMATION CARDS =================

const wgDetails = {
    "Rain Alert": {
        title: "Rain Alert",
        text: "This section explains rainfall risks. Heavy rain can reduce visibility, make roads slippery and cause waterlogging.",
        steps: [
            "Carry an umbrella or raincoat.",
            "Avoid flooded roads and underpasses.",
            "Check local weather updates.",
            "Never touch fallen electrical wires."
        ]
    },
    "Storm Alert": {
        title: "Storm Safety",
        text: "Thunderstorms may bring lightning, strong winds and heavy rain.",
        steps: [
            "Move indoors immediately.",
            "Stay away from windows and rooftops.",
            "Avoid trees, poles and open fields.",
            "Unplug sensitive electrical equipment when safe."
        ]
    },
    "Flood Awareness": {
        title: "Flood Awareness",
        text: "Flooding can happen after prolonged or intense rainfall. This card provides general safety guidance, not a live flood warning.",
        steps: [
            "Move to higher ground when flooding threatens.",
            "Never walk or drive through floodwater.",
            "Keep important documents protected.",
            "Follow official local emergency instructions."
        ]
    },
    "Cyclone Awareness": {
        title: "Cyclone Awareness",
        text: "Cyclones can cause destructive winds, heavy rainfall and coastal flooding. This is educational guidance, not an official cyclone alert.",
        steps: [
            "Follow IMD and local authority warnings.",
            "Keep drinking water, food and medicines ready.",
            "Charge phones and emergency lights.",
            "Follow evacuation instructions immediately."
        ]
    },
    "During a Storm": {
        title: "During a Storm",
        text: "Protect yourself from lightning and dangerous winds.",
        steps: [
            "Stay inside a strong building.",
            "Avoid balconies and exposed rooftops.",
            "Keep away from electrical wires.",
            "Wait for official all-clear instructions."
        ]
    },
    "During Flooding": {
        title: "During Flooding",
        text: "Floodwater can hide open drains, debris and electrical hazards.",
        steps: [
            "Move to higher ground.",
            "Never drive through floodwater.",
            "Switch off electricity only if safe.",
            "Contact emergency services if trapped."
        ]
    },
    "During Extreme Heat": {
        title: "During Extreme Heat",
        text: "High temperatures can cause dehydration and heat-related illness.",
        steps: [
            "Drink water regularly.",
            "Avoid direct sunlight during peak heat.",
            "Wear light, loose clothing.",
            "Seek urgent medical help for confusion or fainting."
        ]
    }
};

function createWeatherDetailModal() {
    if ($("wgDetailModal")) return;

    const modal = document.createElement("div");
    modal.id = "wgDetailModal";
    modal.className = "wg-detail-overlay";

    modal.innerHTML = `
        <div class="wg-detail-panel" role="dialog" aria-modal="true" aria-labelledby="wgDetailTitle">
            <button type="button" class="wg-detail-close" aria-label="Close">&times;</button>
            <span class="eyebrow">WEATHERGUARD INFORMATION</span>
            <h2 id="wgDetailTitle"></h2>
            <p id="wgDetailText"></p>
            <ul id="wgDetailSteps"></ul>
            <button type="button" class="btn primary wg-detail-done">Got it</button>
        </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.classList.remove("show");

    modal.querySelector(".wg-detail-close").onclick = close;
    modal.querySelector(".wg-detail-done").onclick = close;

    modal.addEventListener("click", e => {
        if (e.target === modal) close();
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") close();
    });
}

function openWeatherDetail(title) {
    const detail = wgDetails[title];
    if (!detail) return;

    createWeatherDetailModal();

    $("wgDetailTitle").textContent = detail.title;
    $("wgDetailText").textContent = detail.text;

    $("wgDetailSteps").innerHTML = detail.steps
        .map(step => `<li>${wgEscape(step)}</li>`)
        .join("");

    $("wgDetailModal").classList.add("show");
}

function setupWeatherCards() {
    document.querySelectorAll("#alerts .feature-card, #safety .safety-grid article")
        .forEach(card => {
            const heading = card.querySelector("h3");
            if (!heading) return;

            const title = heading.textContent
                .replace(/^[^\w]+/u, "")
                .trim();

            if (!wgDetails[title]) return;

            card.classList.add("wg-clickable");
            card.setAttribute("role", "button");
            card.setAttribute("tabindex", "0");
            card.setAttribute("aria-label", "Read more about " + title);

            const hint = document.createElement("span");
            hint.className = "wg-read-more";
            hint.textContent = "Read More →";
            card.appendChild(hint);

            card.addEventListener("click", () => openWeatherDetail(title));

            card.addEventListener("keydown", e => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openWeatherDetail(title);
                }
            });
        });
}

// Override preferences handler safely
$("savePreferences").onclick = async () => {
    const prefs = {
        browser: $("browserAlerts").checked,
        email: $("emailAlerts").checked
    };

    localStorage.setItem("wg_preferences", JSON.stringify(prefs));

    if (prefs.browser && "Notification" in window) {
        if (Notification.permission === "default") {
            try {
                await Notification.requestPermission();
            } catch (e) {
                console.warn("Notification permission request failed:", e);
            }
        }

        if (Notification.permission !== "granted") {
            toast("Browser notifications are not permitted. Check browser settings.");
        } else {
            toast("Browser notifications enabled.");
        }
    } else {
        toast("Preferences saved on this browser.");
    }

    if (prefs.email) {
        toast("Email preference saved. Email delivery needs a configured backend.");
    }
};

renderAlertHistory();
setupWeatherCards();

// ================= END WEATHERGUARD ALERT ENGINE =================