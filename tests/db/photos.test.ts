import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createPerson, createStaff, must, PIXEL, type Person } from "../support";

let [owner, stranger, reviewer, money] = [] as unknown as Person[];
beforeAll(async () => {
  [owner, stranger, reviewer, money] = await Promise.all([createPerson("photo"), createPerson("nosy"), createStaff("operations"), createStaff("finance")]);
});

const add = async (by: Person, folder = by.id) => {
  const path = `${folder}/${randomUUID()}.png`;
  const { error } = await by.client.storage.from("photos").upload(path, PIXEL, { contentType: "image/png" });
  return { path, error };
};
const opens = async (by: Person, path: string) => !(await by.client.storage.from("photos").download(path)).error;
const use = (by: Person, path: string | null) => by.client.rpc("set_profile_photo", { p_path: path as string });
const current = async (p: Person) => (await must(p.client.from("profiles").select("avatar_path").eq("id", p.id).single())).data!.avatar_path;

describe("profile photos", () => {
  it("open only for their owner and staff who read profiles", async () => {
    const { path, error } = await add(owner);
    expect(error).toBeNull();
    const { data: staffRoles } = await must(money.client.rpc("my_permissions"));
    expect([await opens(owner, path), await opens(stranger, path), await opens(reviewer, path)]).toEqual([true, false, true]);
    expect(await opens(money, path)).toBe(staffRoles!.includes("publishers.read"));
    await stranger.client.storage.from("photos").remove([path]);
    expect(await opens(owner, path)).toBe(true);
  });

  it("go only in your own folder, and only as images", async () => {
    expect((await add(stranger, owner.id)).error).not.toBeNull();
    const { error } = await owner.client.storage.from("photos").upload(`${owner.id}/${randomUUID()}.png`, "<script>", { contentType: "text/html" });
    expect(error).not.toBeNull();
  });

  it("can be set, changed and removed, but never to someone else's", async () => {
    const { path } = await add(owner);
    await must(use(owner, path));
    expect(await current(owner)).toBe(path);
    expect((await use(stranger, path)).error?.message).toContain("Choose the photo again");
    expect((await use(owner, `${owner.id}/${randomUUID()}.png`)).error?.message).toContain("Choose the photo again");
    await must(use(owner, null));
    expect(await current(owner)).toBeNull();
  });
});
