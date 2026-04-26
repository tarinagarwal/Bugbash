import inquirer from "inquirer";

export async function confirm(message: string): Promise<boolean> {
  const { ok } = await inquirer.prompt([
    { type: "confirm", name: "ok", message, default: false },
  ]);
  return ok;
}

export async function select<T extends string>(
  message: string,
  choices: { name: string; value: T }[],
): Promise<T> {
  const { choice } = await inquirer.prompt([
    { type: "list", name: "choice", message, choices },
  ]);
  return choice;
}

export async function input(message: string): Promise<string> {
  const { value } = await inquirer.prompt([
    { type: "input", name: "value", message },
  ]);
  return value;
}
