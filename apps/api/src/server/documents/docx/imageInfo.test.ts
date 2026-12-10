import { describe, expect, it } from "vitest"
import { imageInfo, InvalidImage } from "./imageInfo"

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAKAAAAAeCAIAAAAkbYJ/AAAACXBIWXMAAA7EAAAOxAGVKw4bAAAAZklEQVRoge3RAQkAIQDAQP0MxjGioT+FCOMuwWBz7TPo+l4HcJfBcQbHGRxncJzBcQbHGRxncJzBcQbHGRxncJzBcQbHGRxncJzBcQbHGRxncJzBcQbHGRxncJzBcQbHGRxn8Gj7AUUzARhl18dOAAAAAElFTkSuQmCC"
const GIF = "R0lGODdhPAAUAIAAAPzKBAAAACwAAAAAPAAUAAACIYSPqcvtD6OctNqLs968+w+G4kiW5omm6sq27gvH8kxzBQA7"
const JPEG = "/9j/4AAQSkZJRgABAQEAYABgAAD//gA7Q1JFQVRPUjogZ2QtanBlZyB2MS4wICh1c2luZyBJSkcgSlBFRyB2ODApLCBxdWFsaXR5ID0gOTAK/9sAQwADAgIDAgIDAwMDBAMDBAUIBQUEBAUKBwcGCAwKDAwLCgsLDQ4SEA0OEQ4LCxAWEBETFBUVFQwPFxgWFBgSFBUU/9sAQwEDBAQFBAUJBQUJFA0LDRQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU/8AAEQgAHgBaAwERAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/aAAwDAQACEQMRAD8A+cq/Hz8ECgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoAKACgAoA//2Q=="

const infoOf = (image: string) => imageInfo(Buffer.from(image, "base64"))

describe("image sizes like getimagesizefromstring", () => {
  it("reads PNG, GIF and JPEG headers", () => {
    expect(infoOf(PNG)).toEqual({ width: 160, height: 30, extension: "png", mime: "image/png" })
    expect(infoOf(GIF)).toEqual({ width: 60, height: 20, extension: "gif", mime: "image/gif" })
    expect(infoOf(JPEG)).toEqual({ width: 90, height: 30, extension: "jpg", mime: "image/jpeg" })
  })

  it("rejects anything else", () => {
    expect(() => imageInfo(Buffer.from("<svg/>"))).toThrow(InvalidImage)
  })
})
