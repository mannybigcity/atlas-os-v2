const form = document.getElementById("sis-booking-preview");
const status = document.getElementById("sis-preview-status");
const button = form.querySelector("button");
form.addEventListener("submit",async (ev)=>{
  ev.preventDefault();
  if(button.disabled) return;
  button.disabled=true;
  status.textContent = "Sending the internal test…";
  const data = new FormData(form);
  try {
    const response = await fetch("/.netlify/functions/sis-booking-preview", {
      method:"POST",
      headers:{"Content-Type":"application/json","X-SIS-Preview-Code":String(data.get("code"))},
      body:JSON.stringify({company:data.get("company"),service:data.get("service"),details:data.get("details"),consent:data.get("consent")==="on"})
    });
    const result=await response.json();
    if(response.ok && result.ok && result.notified){
      status.textContent="Test saved in SIS and accepted by the mail provider. Check the SIS inbox for receipt.";
      form.elements.code.value="";
      return;
    }
    status.textContent=result.saved ? "SIS lead saved, but email was not confirmed. Retrying will not create another lead." : "Test not confirmed. Check the preview configuration and try again.";
  } catch { status.textContent="Test not confirmed. Check the preview connection and try again."; }
  button.disabled=false;
});
