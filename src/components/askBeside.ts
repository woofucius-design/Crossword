/** One request at a time after the first solve. From the second on, someone who took no notice
 *  of one would otherwise never see the other. */
export const askBeside = (solves: number, saving: boolean): boolean => solves >= 1 && (!saving || solves >= 2);
