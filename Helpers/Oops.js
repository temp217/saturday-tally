// An error the person should see, with its HTTP status. Any other error shows "Something went wrong".
export class Oops extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
