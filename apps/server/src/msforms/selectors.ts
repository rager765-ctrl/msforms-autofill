/**
 * Every Microsoft Forms–specific selector lives here.
 *
 * Microsoft doesn't publish these; they come from the `data-automation-id` attributes the
 * live form uses. If Microsoft changes its markup and filling breaks, this is the file to fix.
 * Run an inspect and look at data/debug/last-inspect.json to see what the page contains.
 */
export const SEL = {
  formTitle: '[data-automation-id="formTitle"]',
  startButton: '[data-automation-id="startNowButton"]',
  questionItem: '[data-automation-id="questionItem"]',
  questionTitle: '[data-automation-id="questionTitle"]',
  requiredMarker: '[data-automation-id="requiredStar"], [aria-label="Required"], .office-form-question-required',
  textInput: 'input[data-automation-id="textInput"], textarea[data-automation-id="textInput"], input[type="text"], input[type="number"], input:not([type]), textarea',
  dateInput: '[data-automation-id="dateContainer"] input, input[aria-label*="date picker" i], input[placeholder*="date" i], input[data-automation-id="dateInput"]',
  // The date box is also role="combobox" (it pops up a calendar dialog), so exclude it here.
  dropdownTrigger: '[aria-haspopup="listbox"], [role="combobox"]:not([aria-haspopup="dialog"]):not([data-automation-id="dateContainer"] *)',
  dropdownOption: '[role="option"]',
  otherTextInput: 'input[aria-label*="Other" i], [data-automation-id="otherInput"] input, input[data-automation-id="otherInput"]',
  validationError: '[data-automation-id="validationError"], [role="alert"]',
  nextButton: '[data-automation-id="nextButton"]',
  submitButton: '[data-automation-id="submitButton"]',
  thankYou: '[data-automation-id="thankYouMessage"]',
};

/** Text on the confirmation page, as a fallback when the thank-you element isn't found. */
export const THANK_YOU_TEXT = /your response was submitted|thanks!|thank you/i;

/** The form's own JSON request, which lists every question across every section. */
export const RUNTIME_API = /\/formapi\/api\/.*runtimeForms/i;

/** Hosts that mean "you need to sign in first". */
export const LOGIN_HOSTS = /login\.microsoftonline\.com|login\.live\.com/i;
