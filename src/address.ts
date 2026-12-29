// a plain address such as /for-creators opens the page behind #/for-creators, so shared links and refreshes both work
if (__WEB__ && location.pathname.length > 1) history.replaceState(null, '', '/' + (location.hash || '#' + location.pathname.replace(/\/+$/, '') + location.search))
export { }
