import { expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { CompanyLogo } from "../../components/company-logo";
import { normalize } from "../../shared/core.mjs";
const row=normalize({company:"Sample",position:"Engineer"});
it("renders nothing for missing or broken logos and retries a changed URL",()=>{
 const {container,rerender}=render(<CompanyLogo rows={[row]} />);
 expect(container.querySelector("img")).toBeNull();
 rerender(<CompanyLogo rows={[{...row,logoUrl:"https://img.example/a.png"}]} />);
 fireEvent.error(container.querySelector("img")!);expect(container.querySelector("img")).toBeNull();
 rerender(<CompanyLogo rows={[{...row,logoUrl:"https://img.example/b.png"}]} />);
 expect(container.querySelector("img")).toHaveAttribute("src","https://img.example/b.png");
});
it("uses collected logos before Jobplanet and shows no placeholder on failure",()=>{
 const data={...row,logoUrl:"https://img.example/a.png",jobplanet:{logoUrl:"https://img.example/jp.png"}};
 const {container,rerender}=render(<CompanyLogo rows={[data]} />);
 expect(container.querySelector("img")).toHaveAttribute("src",data.logoUrl);
 fireEvent.error(container.querySelector("img")!);expect(container).toBeEmptyDOMElement();
 rerender(<CompanyLogo rows={[{...data,logoUrl:undefined}]} />);
 expect(container.querySelector("img")).toHaveAttribute("src",data.jobplanet.logoUrl);
});
