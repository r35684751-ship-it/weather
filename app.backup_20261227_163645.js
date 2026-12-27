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
  $("alertHistory").textContent="Last weather update: "+new Date().toLocaleString();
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
   $("alertHistory").textContent="Last weather update: "+new Date().toLocaleString();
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

